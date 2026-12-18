//! Finds files, and whole folders, that exist more than once with exactly the same contents.
//!
//! Sizes narrow it down first, then a hash of each file's first and last 64 KB, and only then
//! a hash of the whole file, so nothing is called a copy unless every byte matches.

use std::{
    collections::HashMap,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
};

use rayon::prelude::*;
use xxhash_rust::xxh3::{xxh3_64, Xxh3};

use super::{
    types::{Copy, DupSet},
    walk::{FileRec, Index},
};

const EDGE: usize = 64 * 1024;
const FOLDER_MIN: u64 = 20 * 1024 * 1024;

fn partial_hash(path: &Path, size: u64) -> Option<u64> {
    let mut f = File::open(path).ok()?;
    let mut buf = vec![0u8; EDGE * 2];
    let head = f.read(&mut buf[..EDGE]).ok()?;
    let mut n = head;
    if size > (EDGE * 2) as u64 {
        f.seek(SeekFrom::End(-(EDGE as i64))).ok()?;
        n += f.read(&mut buf[head..head + EDGE]).ok()?;
    }
    Some(xxh3_64(&buf[..n]))
}

fn full_hash(path: &Path, done: &AtomicU64, cancel: &AtomicBool) -> Option<u128> {
    let mut f = File::open(path).ok()?;
    let mut h = Xxh3::new();
    let mut buf = vec![0u8; 1024 * 1024];
    loop {
        if cancel.load(Ordering::Relaxed) {
            return None;
        }
        let n = f.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        done.fetch_add(n as u64, Ordering::Relaxed);
    }
    Some(h.digest128())
}

/// Signs that a folder is a project whose files refer to each other by path.
const PROJECT_MARKS: &[&str] = &[".git", "package.json", "Cargo.toml", "pyproject.toml", "go.mod", "pom.xml", "build.gradle", "project.godot", "CMakeLists.txt"];

/// Files inside a project are left alone: the project may need each copy where it is.
struct RepoCheck(Mutex<HashMap<PathBuf, bool>>);

impl RepoCheck {
    /// True when any folder above `file` (not `file` itself) is a project.
    fn inside_repo(&self, file: &Path) -> bool {
        let mut chain = Vec::new();
        let mut cur = file.parent();
        let mut answer = false;
        while let Some(dir) = cur {
            if let Some(&known) = self.0.lock().unwrap().get(dir) {
                answer = known;
                break;
            }
            chain.push(dir.to_path_buf());
            if PROJECT_MARKS.iter().any(|m| dir.join(m).exists()) {
                answer = true;
                break;
            }
            cur = dir.parent();
        }
        let mut map = self.0.lock().unwrap();
        for d in chain {
            map.insert(d, answer);
        }
        answer
    }
}

/// Which copy stays: not the one in Downloads or Temp, not one named "(1)" or "Copy", then the oldest.
fn keep_score(path: &str, modified: i64) -> (u32, i64, usize) {
    // Read with "\\" whatever the system, so the same checks work for a Mac's "/" paths.
    let p = path.to_lowercase().replace('/', "\\");
    let name = p.rsplit('\\').next().unwrap_or_default();
    let mut penalty = 0;
    if p.contains("\\temp\\") || p.contains("\\tmp\\") {
        penalty += 4;
    }
    if p.contains("\\downloads\\") {
        penalty += 2;
    }
    if name.contains(" (1)") || name.contains(" (2)") || name.contains(" - copy") || name.starts_with("copy of") {
        penalty += 3;
    }
    (penalty, modified, p.len())
}

/// "report (1).pdf", "report - Copy.pdf" and "Copy of report.pdf" are all "report.pdf".
fn base_name(name: &str) -> String {
    let n = name.to_lowercase();
    let (stem, ext) = match n.rfind('.') {
        Some(i) => (n[..i].to_string(), n[i..].to_string()),
        None => (n.clone(), String::new()),
    };
    let mut s = stem.trim().to_string();
    if let Some(rest) = s.strip_prefix("copy of ") {
        s = rest.to_string();
    }
    for suffix in [" - copy", "- copy", " copy"] {
        if let Some(rest) = s.strip_suffix(suffix) {
            s = rest.to_string();
        }
    }
    if s.ends_with(')') {
        if let Some(open) = s.rfind(" (") {
            if s[open + 2..s.len() - 1].chars().all(|c| c.is_ascii_digit()) {
                s.truncate(open);
            }
        }
    }
    format!("{}{ext}", s.trim())
}

/// Same contents under different names in one folder is on purpose (a take and its final, two
/// sizes of a web image): something refers to each name. Only "(1)" and "Copy" twins count there.
fn deliberate(copies: &[Copy]) -> bool {
    let parent = |p: &str| Path::new(p).parent().map(|d| d.to_string_lossy().to_lowercase());
    let first = parent(&copies[0].path);
    let same_folder = copies.iter().all(|c| parent(&c.path) == first);
    if !same_folder {
        return false;
    }
    let base = |p: &str| base_name(&Path::new(p).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
    let b0 = base(&copies[0].path);
    copies.iter().any(|c| base(&c.path) != b0)
}

fn set_id(first: &str) -> String {
    format!("c{:016x}", xxh3_64(first.to_lowercase().as_bytes()))
}

fn make_set(folder: bool, each: u64, mut copies: Vec<Copy>) -> DupSet {
    copies.sort_by_key(|c| keep_score(&c.path, c.modified));
    let name = Path::new(&copies[0].path).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    DupSet { id: set_id(&copies[0].path), folder, name, each, copies }
}

/// Every file under a folder as (relative path, size, content hash), sorted: equal lists mean equal folders.
fn folder_signature(dir: &Path, known: &HashMap<String, u128>) -> Option<u64> {
    let mut entries = Vec::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d).ok()?.flatten() {
            let md = e.metadata().ok()?;
            let p = e.path();
            if md.is_dir() {
                stack.push(p);
            } else {
                let rel = p.strip_prefix(dir).ok()?.to_string_lossy().to_lowercase();
                let key = p.to_string_lossy().to_lowercase();
                let hash = match known.get(&key) {
                    Some(h) => *h,
                    None if md.len() < 4 * 1024 * 1024 => {
                        let mut buf = Vec::new();
                        File::open(&p).ok()?.read_to_end(&mut buf).ok()?;
                        xxhash_rust::xxh3::xxh3_128(&buf)
                    }
                    // A big file that had no twin elsewhere: these folders can't be equal.
                    None => return None,
                };
                entries.push(format!("{rel}|{}|{hash:032x}", md.len()));
            }
        }
    }
    entries.sort();
    Some(xxh3_64(entries.join("\n").as_bytes()))
}

pub fn find(
    files: Vec<FileRec>,
    idx: &Index,
    in_zone: &(dyn Fn(&str) -> bool + Sync),
    tick: &(dyn Fn(u64, u64) + Sync),
    cancel: &AtomicBool,
) -> Vec<DupSet> {
    let repos = RepoCheck(Mutex::new(HashMap::new()));
    // 1. Same size.
    let mut by_size: HashMap<u64, Vec<FileRec>> = HashMap::new();
    for f in files {
        by_size.entry(f.size).or_default().push(f);
    }
    let candidates: Vec<FileRec> = by_size
        .into_values()
        .filter(|g| g.len() >= 2)
        .flatten()
        .filter(|f| !repos.inside_repo(&f.path))
        .collect();
    // 2. Same first and last 64 KB.
    let partial: Vec<(FileRec, u64)> = candidates
        .into_par_iter()
        .filter_map(|f| partial_hash(&f.path, f.size).map(|h| (f, h)))
        .collect();
    let mut by_partial: HashMap<(u64, u64), Vec<FileRec>> = HashMap::new();
    for (f, h) in partial {
        by_partial.entry((f.size, h)).or_default().push(f);
    }
    let to_hash: Vec<FileRec> = by_partial.into_values().filter(|g| g.len() >= 2).flatten().collect();
    let total: u64 = to_hash.iter().map(|f| f.size).sum();
    // 3. Same everything.
    let done = AtomicU64::new(0);
    let finished = AtomicBool::new(false);
    let hashed: Vec<(FileRec, u128)> = std::thread::scope(|s| {
        s.spawn(|| {
            while !finished.load(Ordering::Relaxed) {
                tick(done.load(Ordering::Relaxed), total);
                std::thread::sleep(std::time::Duration::from_millis(150));
            }
        });
        let r = to_hash.into_par_iter().filter_map(|f| full_hash(&f.path, &done, cancel).map(|h| (f, h))).collect();
        finished.store(true, Ordering::Relaxed);
        r
    });
    if cancel.load(Ordering::Relaxed) {
        return vec![];
    }
    let mut known: HashMap<String, u128> = HashMap::new();
    let mut by_full: HashMap<(u64, u128), Vec<FileRec>> = HashMap::new();
    for (f, h) in hashed {
        known.insert(f.path.to_string_lossy().to_lowercase(), h);
        by_full.entry((f.size, h)).or_default().push(f);
    }
    let file_sets: Vec<DupSet> = by_full
        .into_iter()
        .filter(|(_, g)| g.len() >= 2)
        .map(|((size, _), g)| make_set(false, size, g.into_iter().map(|f| Copy { path: f.path.to_string_lossy().to_string(), modified: f.modified }).collect()))
        .filter(|s| !deliberate(&s.copies))
        .collect();

    // 4. Whole folders: same size and file count, then the same contents file by file.
    let mut by_shape: HashMap<(u64, u64), Vec<String>> = HashMap::new();
    for e in idx.dirs.iter() {
        let s = e.value();
        if s.size >= FOLDER_MIN && s.files >= 2 && in_zone(e.key()) {
            by_shape.entry((s.size, s.files)).or_default().push(e.key().clone());
        }
    }
    let mut folder_sets: Vec<DupSet> = Vec::new();
    for ((size, _), dirs) in by_shape.into_iter().filter(|(_, d)| d.len() >= 2) {
        let mut by_sig: HashMap<u64, Vec<Copy>> = HashMap::new();
        for d in dirs {
            let p = Path::new(&d);
            // A whole project copied twice is fine to report; a folder inside one project is not.
            if repos.inside_repo(p) {
                continue;
            }
            if let Some(sig) = folder_signature(p, &known) {
                let modified = idx.stat(&d).map(|s| s.newest).unwrap_or(0);
                by_sig.entry(sig).or_default().push(Copy { path: d, modified });
            }
        }
        for (_, copies) in by_sig.into_iter().filter(|(_, c)| c.len() >= 2) {
            // Two copies where one sits inside the other are not a pair.
            let nested = copies.iter().any(|a| copies.iter().any(|b| a.path != b.path && b.path.starts_with(&format!("{}\\", a.path))));
            if !nested {
                folder_sets.push(make_set(true, size, copies));
            }
        }
    }
    // Keep only the outermost folders, and drop file pairs that a folder pair already covers.
    let all_roots: Vec<String> = folder_sets.iter().flat_map(|s| s.copies.iter().map(|c| format!("{}\\", c.path.to_lowercase()))).collect();
    let strictly_inside = |p: &str| {
        let l = p.to_lowercase();
        all_roots.iter().any(|r| l.starts_with(r.as_str()))
    };
    folder_sets.retain(|s| !s.copies.iter().all(|c| strictly_inside(&c.path)));
    let folder_roots: Vec<String> = folder_sets.iter().flat_map(|s| s.copies.iter().map(|c| format!("{}\\", c.path.to_lowercase()))).collect();
    let mut sets: Vec<DupSet> = file_sets
        .into_iter()
        .filter(|s| !s.copies.iter().all(|c| folder_roots.iter().any(|r| c.path.to_lowercase().starts_with(r.as_str()))))
        .collect();
    // Real case for folder paths, which came from the lowercase index.
    for s in &mut folder_sets {
        for c in &mut s.copies {
            if let Ok(p) = std::fs::canonicalize(&c.path) {
                c.path = p.to_string_lossy().trim_start_matches(r"\\?\").to_string();
            }
        }
        s.name = Path::new(&s.copies[0].path).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    }
    sets.extend(folder_sets);
    // A pile of tiny pairs hides the ones worth the time.
    sets.retain(|s| s.each * (s.copies.len() as u64 - 1) >= 5 * 1024 * 1024);
    sets.sort_by_key(|s| std::cmp::Reverse(s.each * (s.copies.len() as u64 - 1)));
    sets.truncate(200);
    sets
}

#[cfg(test)]
mod tests {
    use super::*;

    /// "C:\a\x.zip" as this system writes it: unchanged on Windows, "/a/x.zip" on a Mac.
    fn here(p: &str) -> String {
        if cfg!(windows) { p.to_string() } else { p.replacen("C:", "", 1).replace('\\', "/") }
    }

    #[test]
    fn copy_names_fold_to_the_original() {
        assert_eq!(base_name("Project_Phase_2 (1).zip"), "project_phase_2.zip");
        assert_eq!(base_name("report - Copy.pdf"), "report.pdf");
        assert_eq!(base_name("Copy of notes.txt"), "notes.txt");
        assert_eq!(base_name("take1.wav"), "take1.wav");
        let c = |p: &str| Copy { path: here(p), modified: 0 };
        assert!(deliberate(&[c(r"C:\a\take1.wav"), c(r"C:\a\final.wav")]));
        assert!(!deliberate(&[c(r"C:\a\x.zip"), c(r"C:\a\x (1).zip")]));
        assert!(!deliberate(&[c(r"C:\a\x.zip"), c(r"C:\b\y.zip")]));
    }

    #[test]
    fn the_original_is_kept() {
        let a = keep_score(&here(r"C:\Users\x\Documents\report.pdf"), 100);
        let b = keep_score(&here(r"C:\Users\x\Downloads\report (1).pdf"), 50);
        assert!(a < b);
        let older = keep_score(&here(r"C:\Users\x\Pictures\a.jpg"), 10);
        let newer = keep_score(&here(r"C:\Users\x\Pictures\b.jpg"), 20);
        assert!(older < newer);
    }
}
