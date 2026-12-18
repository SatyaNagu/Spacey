//! The engine: read a drive, sort what can go into tiers, find copies, clean, and report.

pub mod clean;
pub mod dupes;
pub mod elevate;
pub mod inventory;
pub mod places;
pub mod rules;
pub mod types;
pub mod walk;
pub mod win;

use std::{
    path::Path,
    sync::atomic::AtomicBool,
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use clean::Cleaner;
use inventory::Inventory;
use places::{norm, Places};
use types::{DupSet, Item, ItemReport, Progress, Report, ScanResult};
use walk::{CopyZone, Index};

pub struct Session {
    pub places: Places,
    pub idx: Index,
    pub inv: Inventory,
    pub items: Vec<Item>,
    pub dupes: Vec<DupSet>,
    pub report: Option<Report>,
    /// The items of the last clean, as they stood after it (sizes are what was left).
    pub cleaned: Vec<Item>,
    pub elevated: bool,
}

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

/// "Jun 2025".
pub fn fmt_month(ts: i64) -> String {
    if ts <= 0 {
        return "a long time ago".into();
    }
    const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    // Days since 1970 to a calendar date (civil-from-days).
    let z = ts / 86_400 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{} {}", MONTHS[(m - 1) as usize], y)
}

/// Where copies are looked for: the user's own folders and the drive's non-system folders.
pub struct Zone {
    user: Option<String>,
    root: String,
}

static SKIP_TOP: &[&str] = &[
    "", "windows", "programfiles", "programfilesx86", "programdata", "users", "recyclebin", "systemvolumeinformation",
    "recovery", "perflogs", "onedrivetemp", "xboxgames", "windowsapps", "wpsystem", "windowsbt", "windowsws", "configmsi",
    "msocache", "intel", "amd", "nvidia", "drivers", "swsetup", "steamlibrary", "steam", "epicgames", "games", "riotgames",
    "eagames", "goggames", "gog", "ubisoft", "battlenet", "documentsandsettings", "inetpub", "flutter", "android", "nvm4w",
    "opt", "tmp", "temp", "oem", "xbox", "msys64", "cygwin64", "tools", "src",
    // A Mac's own top-level folders.
    "applications", "library", "system", "private", "usr", "bin", "sbin", "cores", "volumes", "dev", "etc", "var",
];
static SKIP_PART: &[&str] = &["\\node_modules", "\\.git", "\\appdata", "\\$recycle.bin", "\\site-packages", "\\__pycache__", "\\.venv", "\\venv\\", "\\target\\", "\\steamapps"];

impl Zone {
    pub fn new(places: &Places) -> Zone {
        Zone {
            // Kept with "\\" whatever the system, so one set of checks works on Windows and on a Mac.
            user: places.user.as_ref().map(|u| u.to_string_lossy().to_lowercase().replace('/', "\\").trim_end_matches('\\').to_string()),
            root: places.root.to_string_lossy().to_lowercase().replace('/', "\\"),
        }
    }
}

impl CopyZone for Zone {
    fn wants(&self, d: &str) -> bool {
        let d = &d.replace('/', "\\");
        if SKIP_PART.iter().any(|p| d.contains(p)) || d.ends_with("\\target") {
            return false;
        }
        if let Some(u) = &self.user {
            if d == u {
                return true;
            }
            if let Some(rest) = d.strip_prefix(&format!("{u}\\")) {
                // A Mac's ~/Library is where apps keep their own files, like AppData on Windows.
                if cfg!(not(windows)) && (rest == "library" || rest.starts_with("library\\")) {
                    return false;
                }
                return !rest.split('\\').any(|c| c.starts_with('.'));
            }
        }
        let Some(rest) = d.strip_prefix(&self.root) else { return false };
        let top = norm(rest.split('\\').next().unwrap_or_default());
        !SKIP_TOP.contains(&top.as_str()) && !top.starts_with("python") && !rest.split('\\').any(|c| c.starts_with('.'))
    }
}

pub fn scan(places: Places, emit: &(dyn Fn(Progress) + Sync), cancel: &AtomicBool) -> (ScanResult, Session) {
    let started = Instant::now();
    let root = places.root.to_string_lossy().to_string();
    let drive = win::drives().into_iter().find(|d| d.root.eq_ignore_ascii_case(&root));
    let (total, free) = drive.map(|d| (d.total, d.free)).unwrap_or((0, 0));
    let used = total.saturating_sub(free);
    let zone = Zone::new(&places);
    let tick = |bytes: u64, files: u64| {
        emit(Progress { phase: "scan".into(), done: bytes, total: used, label: format!("{files}") });
    };
    let idx = walk::walk(Path::new(&root), &zone, &tick, cancel);
    emit(Progress { phase: "sort".into(), done: 0, total: 0, label: String::new() });
    let inv = inventory::gather();
    let elevated = win::elevated();
    let items = rules::Ctx { places: &places, idx: &idx, inv: &inv, now: now(), elevated }.run();
    let result = ScanResult {
        root,
        total,
        free,
        counted: idx.bytes.load(std::sync::atomic::Ordering::Relaxed),
        files: idx.count.load(std::sync::atomic::Ordering::Relaxed),
        unreadable: idx.unreadable.load(std::sync::atomic::Ordering::Relaxed),
        items: items.clone(),
        took_ms: started.elapsed().as_millis() as u64,
        elevated,
    };
    let session = Session { places, idx, inv, items, dupes: vec![], report: None, cleaned: vec![], elevated };
    (result, session)
}

pub fn copies(s: &mut Session, emit: &(dyn Fn(Progress) + Sync), cancel: &AtomicBool) -> Vec<DupSet> {
    let files = std::mem::take(&mut *s.idx.files.lock().unwrap());
    let zone = Zone::new(&s.places);
    let in_zone = |d: &str| zone.wants(d);
    let tick = |done: u64, total: u64| emit(Progress { phase: "copies".into(), done, total, label: String::new() });
    s.dupes = dupes::find(files, &s.idx, &in_zone, &tick, cancel);
    s.dupes.clone()
}

fn totals(items: Vec<ItemReport>, free_before: u64, root: &str, elevated: bool) -> Report {
    let mut r = Report { free_before, free_after: win::free_space(root), ..Default::default() };
    for i in &items {
        r.expected += i.expected;
        r.left += i.left;
        if i.recycled {
            r.recycled += i.cleared;
        } else {
            r.cleared += i.cleared;
        }
    }
    // The second, administrator copy is started through Windows' PowerShell, so only Windows offers it.
    r.admin_can_finish = cfg!(windows) && !elevated && items.iter().any(|i| i.left > 0 && i.reasons.iter().any(|x| x.kind == "admin"));
    r.items = items;
    r
}

/// What is left of an item after a clean, re-measured so the list stays honest.
fn shrink(item: &Item, left: u64) -> Item {
    let mut next = item.clone();
    for t in &mut next.targets {
        let p = Path::new(&t.path);
        t.size = if !p.exists() { 0 } else if p.is_file() { std::fs::metadata(p).map(|m| m.len()).unwrap_or(0) } else { walk::measure(p).size.min(t.size) };
    }
    next.targets.retain(|t| t.size > 0 || item.action != types::Action::Delete);
    next.size = left;
    next
}

pub fn clean(s: &mut Session, ids: &[String], copy_ids: &[String], on_item: &(dyn Fn(Progress, &ItemReport) + Sync)) -> Report {
    let root = s.places.root.to_string_lossy().to_string();
    let free_before = win::free_space(&root);
    let picked: Vec<Item> = s.items.iter().filter(|i| ids.contains(&i.id)).cloned().collect();
    let sets: Vec<DupSet> = s.dupes.iter().filter(|d| copy_ids.contains(&d.id)).cloned().collect();
    let total = (picked.len() + sets.len()) as u64;
    let cleaner = Cleaner { inv: &s.inv, elevated: s.elevated, finishing: false };
    let mut reports = Vec::new();
    for (n, item) in picked.iter().enumerate() {
        let r = cleaner.clean_item(item);
        on_item(Progress { phase: "clean".into(), done: n as u64 + 1, total, label: item.title.clone() }, &r);
        reports.push(r);
    }
    for (n, set) in sets.iter().enumerate() {
        let r = cleaner.recycle_copies(set);
        on_item(Progress { phase: "clean".into(), done: (picked.len() + n) as u64 + 1, total, label: set.name.clone() }, &r);
        reports.push(r);
    }
    // The list now shows only what is left.
    s.cleaned = picked.iter().zip(&reports).filter(|(_, r)| r.left > 0).map(|(i, r)| shrink(i, r.left)).collect();
    s.items = s
        .items
        .iter()
        .filter_map(|i| match reports.iter().find(|r| r.id == i.id) {
            Some(r) if r.left == 0 => None,
            Some(r) => Some(shrink(i, r.left)),
            None => Some(i.clone()),
        })
        .collect();
    s.dupes.retain(|d| !reports.iter().any(|r| r.id == d.id && r.left == 0));
    let report = totals(reports, free_before, &root, s.elevated);
    s.report = Some(report.clone());
    report
}

/// Folds the administrator pass into the report the user is looking at.
pub fn merge_finish(s: &mut Session, results: Vec<ItemReport>) -> Report {
    let root = s.places.root.to_string_lossy().to_string();
    let Some(mut report) = s.report.take() else { return Report::default() };
    for r in &results {
        if let Some(prev) = report.items.iter_mut().find(|p| p.id == r.id) {
            prev.left = r.left.min(prev.expected);
            prev.cleared = prev.expected - prev.left;
            prev.reasons = r.reasons.clone();
        }
        let cleaned = s.cleaned.iter().find(|i| i.id == r.id).cloned();
        s.items.retain(|i| i.id != r.id);
        if let Some(i) = cleaned.filter(|_| r.left > 0) {
            s.items.push(shrink(&i, r.left));
        }
    }
    s.cleaned.retain(|i| results.iter().any(|r| r.id == i.id && r.left > 0));
    let mut merged = totals(report.items.clone(), report.free_before, &root, true);
    merged.admin_can_finish = false;
    merged.finished_as_admin = true;
    report = merged;
    s.report = Some(report.clone());
    report
}

/// The leftovers that an administrator could clear, ready to be written as a job.
pub fn admin_leftovers(s: &Session) -> Vec<Item> {
    let Some(report) = &s.report else { return vec![] };
    s.cleaned
        .iter()
        .filter(|i| report.items.iter().any(|r| r.id == i.id && r.left > 0 && r.reasons.iter().any(|x| x.kind == "admin")))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn months_read_plainly() {
        assert_eq!(fmt_month(1_750_000_000), "Jun 2025");
        assert_eq!(fmt_month(0), "a long time ago");
    }

    #[test]
    #[cfg(not(windows))]
    fn copies_on_a_mac_are_looked_for_in_the_home_folder() {
        let z = Zone { user: Some(r"\users\sam".into()), root: r"\".into() };
        assert!(z.wants("/users/sam/downloads"));
        assert!(z.wants("/users/sam/documents/photos"));
        assert!(!z.wants("/users/sam/library/caches"));
        assert!(!z.wants("/users/sam/.cache"));
        assert!(!z.wants("/applications/xcode.app"));
        assert!(!z.wants("/system/library"));
    }

    #[test]
    #[cfg(windows)]
    fn copies_are_looked_for_only_in_the_users_own_places() {
        let z = Zone { user: Some(r"c:\users\sam".into()), root: r"c:\".into() };
        assert!(z.wants(r"c:\users\sam\downloads"));
        assert!(z.wants(r"c:\users\sam\documents\photos"));
        assert!(!z.wants(r"c:\users\sam\appdata\local\temp"));
        assert!(!z.wants(r"c:\users\sam\.cache"));
        assert!(!z.wants(r"c:\users\sam\projects\app\node_modules\x"));
        assert!(!z.wants(r"c:\windows\system32"));
        assert!(z.wants(r"c:\photos backup"));
        assert!(!z.wants(r"c:\"));
    }
}
