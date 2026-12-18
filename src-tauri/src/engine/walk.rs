//! Reads the whole drive once, in parallel, and remembers how big every folder is.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
    time::UNIX_EPOCH,
};

use dashmap::DashMap;
use rayon::prelude::*;

#[cfg(windows)]
use std::os::windows::fs::MetadataExt;

const REPARSE_POINT: u32 = 0x400;
/// Files that live in the cloud and take no room here (OneDrive "online-only").
const CLOUD_ONLY: u32 = 0x0040_0000 | 0x0004_0000 | 0x1000;
/// Files this size and up are compared later to find copies.
pub const COPY_MIN: u64 = 1024 * 1024;

#[derive(Clone, Copy, Debug, Default)]
pub struct DirStat {
    pub size: u64,
    pub files: u64,
    pub newest: i64,
}

#[derive(Clone, Debug)]
pub struct FileRec {
    pub path: PathBuf,
    pub size: u64,
    pub modified: i64,
}

pub struct Index {
    /// Every folder that matters, by lowercase path.
    pub dirs: DashMap<String, DirStat>,
    pub files: Mutex<Vec<FileRec>>,
    pub unreadable: AtomicU64,
    pub bytes: AtomicU64,
    pub count: AtomicU64,
    pub cancel: AtomicBool,
}

impl Index {
    fn new() -> Index {
        Index {
            dirs: DashMap::new(),
            files: Mutex::new(Vec::new()),
            unreadable: AtomicU64::new(0),
            bytes: AtomicU64::new(0),
            count: AtomicU64::new(0),
            cancel: AtomicBool::new(false),
        }
    }

    /// The size of a folder, or of a single file. Folders the walk skipped as tiny are measured now.
    pub fn stat(&self, path: &str) -> Option<DirStat> {
        let key = path.trim_end_matches('\\').to_lowercase();
        if let Some(s) = self.dirs.get(&key) {
            return Some(*s);
        }
        let p = Path::new(path);
        let md = fs::symlink_metadata(p).ok()?;
        if md.is_dir() {
            Some(measure(p))
        } else {
            Some(DirStat { size: md.len(), files: 1, newest: mtime(&md) })
        }
    }
}

pub fn mtime(md: &fs::Metadata) -> i64 {
    md.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(windows)]
fn attrs(md: &fs::Metadata) -> u32 {
    md.file_attributes()
}
#[cfg(not(windows))]
fn attrs(_md: &fs::Metadata) -> u32 {
    0
}

/// Folders a walk from "/" must not enter on a Mac: other drives, and the system's second view of
/// the data volume, which would count every file twice.
#[cfg(not(windows))]
fn skip_dir(p: &Path) -> bool {
    matches!(p.to_str(), Some("/Volumes" | "/System/Volumes" | "/dev" | "/proc" | "/sys" | "/private/var/vm" | "/Network"))
}
#[cfg(windows)]
fn skip_dir(_p: &Path) -> bool {
    false
}

/// Sums one folder directly, without the index. For small folders and re-measuring after a clean.
pub fn measure(path: &Path) -> DirStat {
    let mut total = DirStat::default();
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let Ok(md) = e.metadata() else { continue };
            let a = attrs(&md);
            if a & REPARSE_POINT != 0 {
                continue;
            }
            if md.is_dir() {
                stack.push(e.path());
            } else if a & CLOUD_ONLY == 0 {
                total.size += md.len();
                total.files += 1;
                total.newest = total.newest.max(mtime(&md));
            }
        }
    }
    total
}

/// Decides which files are worth comparing for copies: the user's own folders, not app internals.
pub trait CopyZone: Sync {
    fn wants(&self, dir_lower: &str) -> bool;
}

fn walk_dir(path: &Path, depth: u32, idx: &Index, zone: &dyn CopyZone) -> DirStat {
    if idx.cancel.load(Ordering::Relaxed) {
        return DirStat::default();
    }
    let rd = match fs::read_dir(path) {
        Ok(rd) => rd,
        Err(_) => {
            idx.unreadable.fetch_add(1, Ordering::Relaxed);
            return DirStat::default();
        }
    };
    let lower = path.to_string_lossy().to_lowercase();
    let collect_copies = zone.wants(&lower);
    let mut here = DirStat::default();
    let mut subdirs = Vec::new();
    let mut found = Vec::new();
    for e in rd.flatten() {
        // On Windows this comes from the directory listing itself: no extra disk read.
        let Ok(md) = e.metadata() else { continue };
        let a = attrs(&md);
        if a & REPARSE_POINT != 0 {
            continue;
        }
        if md.is_dir() {
            if skip_dir(&e.path()) {
                continue;
            }
            subdirs.push(e.path());
        } else if a & CLOUD_ONLY == 0 {
            let len = md.len();
            let m = mtime(&md);
            here.size += len;
            here.files += 1;
            here.newest = here.newest.max(m);
            if collect_copies && len >= COPY_MIN {
                found.push(FileRec { path: e.path(), size: len, modified: m });
            }
        }
    }
    idx.bytes.fetch_add(here.size, Ordering::Relaxed);
    idx.count.fetch_add(here.files, Ordering::Relaxed);
    if !found.is_empty() {
        idx.files.lock().unwrap().extend(found);
    }
    let children: Vec<DirStat> = subdirs.par_iter().map(|d| walk_dir(d, depth + 1, idx, zone)).collect();
    let mut total = here;
    for c in children {
        total.size += c.size;
        total.files += c.files;
        total.newest = total.newest.max(c.newest);
    }
    // Small deep folders are not remembered; they are measured again if a rule asks.
    if depth <= 5 || total.size >= 512 * 1024 {
        idx.dirs.insert(lower, total);
    }
    total
}

/// Walks everything under `root`. `tick` is called often from a side thread with bytes and files so far.
pub fn walk(root: &Path, zone: &dyn CopyZone, tick: &(dyn Fn(u64, u64) + Sync), cancel: &AtomicBool) -> Index {
    let idx = Index::new();
    let done = AtomicBool::new(false);
    std::thread::scope(|s| {
        s.spawn(|| {
            while !done.load(Ordering::Relaxed) {
                std::thread::sleep(std::time::Duration::from_millis(120));
                if cancel.load(Ordering::Relaxed) {
                    idx.cancel.store(true, Ordering::Relaxed);
                }
                tick(idx.bytes.load(Ordering::Relaxed), idx.count.load(Ordering::Relaxed));
            }
        });
        walk_dir(root, 0, &idx, zone);
        done.store(true, Ordering::Relaxed);
    });
    idx
}
