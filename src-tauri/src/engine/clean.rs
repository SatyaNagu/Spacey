//! Removes what the user picked, keeps going past anything Windows refuses, and says why each
//! byte that stayed, stayed.

use std::{
    collections::BTreeMap,
    fs, io,
    path::Path,
    process::Command,
};

use super::{
    inventory::Inventory,
    types::{Action, DupSet, Item, ItemReport, Reason},
    walk::measure,
    win,
};

#[cfg(windows)]
use std::os::windows::{fs::MetadataExt, process::CommandExt};

const REPARSE_POINT: u32 = 0x400;
const NO_WINDOW: u32 = 0x0800_0000;

pub struct Cleaner<'a> {
    pub inv: &'a Inventory,
    pub elevated: bool,
    /// True in the administrator pass: Docker's disk is shrunk instead of pruned.
    pub finishing: bool,
}

struct Fail {
    path: String,
    code: i32,
    bytes: u64,
    message: String,
}

#[derive(Default)]
struct Run {
    /// Folders a running program is using, with that program's name. Never deleted.
    protect: Vec<(String, String)>,
    fails: Vec<Fail>,
    kept: Vec<(String, String, u64)>,
}

impl Run {
    fn protected_by(&self, lower: &str) -> Option<&str> {
        self.protect.iter().find(|(p, _)| lower == p || lower.starts_with(&format!("{p}\\"))).map(|(_, app)| app.as_str())
    }
    fn above_protected(&self, lower: &str) -> bool {
        self.protect.iter().any(|(p, _)| p.starts_with(&format!("{lower}\\")))
    }
    fn fail(&mut self, path: &Path, e: &io::Error, bytes: u64) {
        self.fails.push(Fail {
            path: path.to_string_lossy().to_string(),
            code: e.raw_os_error().unwrap_or(0),
            bytes,
            message: e.to_string(),
        });
    }
}

#[cfg(windows)]
fn is_reparse(md: &fs::Metadata) -> bool {
    md.file_attributes() & REPARSE_POINT != 0
}
#[cfg(not(windows))]
fn is_reparse(md: &fs::Metadata) -> bool {
    md.file_type().is_symlink()
}

fn remove_file(p: &Path, run: &mut Run, size: u64) -> bool {
    match fs::remove_file(p) {
        Ok(()) => true,
        Err(e) if e.kind() == io::ErrorKind::NotFound => true,
        Err(e) => {
            // A read-only file refuses to go until the flag is cleared.
            if let Ok(md) = fs::metadata(p) {
                let mut perm = md.permissions();
                if perm.readonly() {
                    #[allow(clippy::permissions_set_readonly_false)]
                    perm.set_readonly(false);
                    if fs::set_permissions(p, perm).is_ok() && fs::remove_file(p).is_ok() {
                        return true;
                    }
                }
            }
            run.fail(p, &e, size);
            false
        }
    }
}

/// Deletes a file or folder tree. Returns true when nothing of it is left.
fn rm(p: &Path, run: &mut Run) -> bool {
    let lower = p.to_string_lossy().to_lowercase();
    if let Some(app) = run.protected_by(&lower) {
        let size = measure(p).size;
        let app = app.to_string();
        run.kept.push((p.to_string_lossy().to_string(), app, size));
        return false;
    }
    let md = match fs::symlink_metadata(p) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return true,
        Err(e) => {
            run.fail(p, &e, 0);
            return false;
        }
    };
    if is_reparse(&md) {
        // A link: remove the link itself, never what it points to.
        let r = if md.is_dir() { fs::remove_dir(p) } else { fs::remove_file(p) };
        return match r {
            Ok(()) => true,
            Err(e) => {
                run.fail(p, &e, 0);
                false
            }
        };
    }
    if !md.is_dir() {
        return remove_file(p, run, md.len());
    }
    let mut all = true;
    match fs::read_dir(p) {
        Ok(rd) => {
            for e in rd.flatten() {
                if !rm(&e.path(), run) {
                    all = false;
                }
            }
        }
        Err(e) => {
            run.fail(p, &e, measure(p).size);
            return false;
        }
    }
    if !all || run.above_protected(&lower) {
        return false;
    }
    match fs::remove_dir(p) {
        Ok(()) => true,
        Err(e) if e.kind() == io::ErrorKind::NotFound => true,
        Err(e) => {
            run.fail(p, &e, 0);
            false
        }
    }
}

fn quiet(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    cmd.creation_flags(NO_WINDOW);
    cmd
}

fn run_tool(program: &str, args: &[&str]) -> (bool, String) {
    match quiet(&mut Command::new(program)).args(args).output() {
        Ok(o) => (o.status.success(), format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr))),
        Err(e) => (false, e.to_string()),
    }
}

/// "Total reclaimed space: 8.277GB" -> bytes.
fn reclaimed(text: &str) -> u64 {
    text.lines()
        .filter_map(|l| l.split_once("reclaimed space:").map(|(_, v)| v.trim().to_string()))
        .filter_map(|v| {
            let num: String = v.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
            let unit = v[num.len()..].trim().to_uppercase();
            let n: f64 = num.parse().ok()?;
            let mult = match unit.as_str() {
                "KB" => 1e3,
                "MB" => 1e6,
                "GB" => 1e9,
                "TB" => 1e12,
                _ => 1.0,
            };
            Some((n * mult).round() as u64)
        })
        .sum()
}

fn gb(bytes: u64) -> String {
    let g = bytes as f64 / 1024f64.powi(3);
    if g >= 1.0 { format!("{g:.1} GB") } else { format!("{:.0} MB", bytes as f64 / 1024f64.powi(2)) }
}

fn process_running(names: &[&str]) -> bool {
    use sysinfo::{ProcessRefreshKind, RefreshKind, System};
    let sys = System::new_with_specifics(RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing()));
    sys.processes().values().any(|p| {
        let n = p.name().to_string_lossy().to_lowercase();
        names.iter().any(|x| n == *x)
    })
}

impl Cleaner<'_> {
    fn reason(&self, kind: &str, text: String, bytes: u64) -> Reason {
        Reason { kind: kind.into(), text, apps: vec![], paths: vec![], bytes }
    }

    /// Turns raw failures into a few plain reasons.
    fn explain(&self, run: Run) -> Vec<Reason> {
        let mut reasons = Vec::new();
        let mut by_app: BTreeMap<String, (u64, Vec<String>)> = BTreeMap::new();
        for (path, app, size) in run.kept {
            let e = by_app.entry(app).or_default();
            e.0 += size;
            e.1.push(path);
        }
        for (app, (bytes, paths)) in by_app {
            reasons.push(Reason { kind: "inUse".into(), text: format!("Kept because {app} is using it right now."), apps: vec![app], paths, bytes });
        }
        let mut denied = Vec::new();
        let mut busy = Vec::new();
        let mut other = Vec::new();
        for f in run.fails {
            match f.code {
                5 => denied.push(f),
                32 | 33 => busy.push(f),
                _ => other.push(f),
            }
        }
        if !denied.is_empty() {
            let bytes = denied.iter().map(|f| f.bytes).sum();
            let paths = denied.iter().take(5).map(|f| f.path.clone()).collect();
            let (kind, text) = if self.elevated {
                ("other", "Windows wouldn't allow it, even with admin permission. Another app may be using it.".to_string())
            } else {
                ("admin", "Windows needs admin permission to remove these.".to_string())
            };
            reasons.push(Reason { kind: kind.into(), text, apps: vec![], paths, bytes });
        }
        if !busy.is_empty() {
            let files: Vec<String> = busy.iter().take(8).map(|f| f.path.clone()).collect();
            let apps = win::who_holds(&files);
            let bytes = busy.iter().map(|f| f.bytes).sum();
            let text = match apps.len() {
                0 => "Another app has these files open. Close other apps and try again.".to_string(),
                1 => format!("{} has these files open. Close it and try again.", apps[0]),
                _ => format!("{} have these files open. Close them and try again.", apps.join(", ")),
            };
            reasons.push(Reason { kind: "inUse".into(), text, apps, paths: files.into_iter().take(5).collect(), bytes });
        }
        if !other.is_empty() {
            let bytes = other.iter().map(|f| f.bytes).sum();
            let text = format!("Windows said: {}", other[0].message);
            reasons.push(Reason { kind: "other".into(), text, apps: vec![], paths: other.iter().take(5).map(|f| f.path.clone()).collect(), bytes });
        }
        reasons
    }

    fn protect_for(&self, target: &str) -> Vec<(String, String)> {
        let t = target.trim_end_matches('\\').to_lowercase();
        let depth = t.split('\\').count();
        let mut out = Vec::new();
        for p in &self.inv.procs {
            for used in std::iter::once(&p.exe).chain(p.paths.iter()) {
                if used.starts_with(&format!("{t}\\")) {
                    // Keep the whole package or app folder the program runs from, not just one file.
                    // Two levels below the target (npm-cache\_npx\<package>), or the file itself if it sits right inside.
                    let parts: Vec<&str> = used.split('\\').collect();
                    let n = parts.len();
                    let keep_len = if n - 1 > depth { (depth + 2).min(n - 1) } else { n };
                    let keep = parts[..keep_len].join("\\");
                    out.push((keep, p.name.clone()));
                }
            }
        }
        out
    }

    fn delete_targets(&self, item: &Item) -> ItemReport {
        let mut run = Run::default();
        for t in &item.targets {
            run.protect.extend(self.protect_for(&t.path));
            let p = Path::new(&t.path);
            if t.contents_only {
                if let Ok(rd) = fs::read_dir(p) {
                    for e in rd.flatten() {
                        if let Some(prefix) = &t.keep_prefix {
                            if e.file_name().to_string_lossy().starts_with(prefix.as_str()) {
                                continue;
                            }
                        }
                        rm(&e.path(), &mut run);
                    }
                }
            } else {
                rm(p, &mut run);
            }
        }
        let left = self.left_of(item);
        let reasons = self.explain(run);
        report(item, left, reasons)
    }

    /// What is still there for an item, not counting the parts it was told to keep.
    fn left_of(&self, item: &Item) -> u64 {
        item.targets
            .iter()
            .map(|t| {
                let p = Path::new(&t.path);
                if !p.exists() {
                    return 0;
                }
                if p.is_file() {
                    return fs::metadata(p).map(|m| m.len()).unwrap_or(0);
                }
                let mut size = measure(p).size;
                if let Some(prefix) = &t.keep_prefix {
                    for e in fs::read_dir(p).into_iter().flatten().flatten() {
                        if e.file_name().to_string_lossy().starts_with(prefix.as_str()) {
                            size = size.saturating_sub(measure(&e.path()).size);
                        }
                    }
                }
                size.min(t.size.max(size))
            })
            .sum::<u64>()
            .min(item.size)
    }

    fn docker(&self, item: &Item) -> ItemReport {
        let disk = item.arg.clone().unwrap_or_default();
        let before = fs::metadata(&disk).map(|m| m.len()).unwrap_or(item.size);
        if self.finishing {
            if process_running(&["docker desktop.exe", "com.docker.backend.exe"]) {
                let r = self.reason("docker", "Close Docker Desktop, then press Finish again to shrink Docker's file.".into(), before);
                return report(item, before, vec![r]);
            }
            run_tool("wsl", &["--terminate", "docker-desktop"]);
            let script = std::env::temp_dir().join("spacey-compact.txt");
            let _ = fs::write(&script, format!("select vdisk file=\"{disk}\"\nattach vdisk readonly\ncompact vdisk\ndetach vdisk\nexit\n"));
            let (ok, out) = run_tool("diskpart", &["/s", &script.to_string_lossy()]);
            let after = fs::metadata(&disk).map(|m| m.len()).unwrap_or(before);
            let mut reasons = vec![];
            if !ok {
                reasons.push(self.reason("other", format!("Couldn't shrink Docker's file: {}", out.lines().last().unwrap_or_default()), after));
            } else if after > 0 {
                reasons.push(self.reason("kept", "What's left is Docker itself and your saved data.".into(), after));
            }
            return report(item, after, reasons);
        }
        let (running, _) = run_tool("docker", &["info", "--format", "{{.ServerVersion}}"]);
        if !running {
            let r = self.reason("docker", "Docker isn't running. Start Docker Desktop, then try again.".into(), before);
            return report(item, before, vec![r]);
        }
        let mut freed_inside = 0;
        for args in [
            &["container", "prune", "-f"][..],
            &["image", "prune", "-a", "-f"][..],
            &["builder", "prune", "-a", "-f"][..],
            &["network", "prune", "-f"][..],
        ] {
            let (_, out) = run_tool("docker", args);
            freed_inside += reclaimed(&out);
        }
        // Tell the disk which blocks are free, so shrinking it later can give them back.
        run_tool("wsl", &["-d", "docker-desktop", "-u", "root", "--", "fstrim", "-a"]);
        let after = fs::metadata(&disk).map(|m| m.len()).unwrap_or(before);
        let text = format!(
            "Freed {} inside Docker. To give the space back to Windows, close Docker Desktop and press Finish (needs admin permission).",
            gb(freed_inside)
        );
        let kind = if self.elevated { "docker" } else { "admin" };
        report(item, after, vec![self.reason(kind, text, after)])
    }

    fn hibernate(&self, item: &Item) -> ItemReport {
        if !self.elevated {
            let r = self.reason("admin", "Turning off hibernation needs admin permission.".into(), item.size);
            return report(item, item.size, vec![r]);
        }
        let (ok, out) = run_tool("powercfg", &["/hibernate", "off"]);
        let left = item.targets.first().and_then(|t| fs::metadata(&t.path).ok()).map(|m| m.len()).unwrap_or(0);
        let reasons = if ok || left == 0 { vec![] } else { vec![self.reason("other", format!("powercfg said: {}", out.trim()), left)] };
        report(item, left, reasons)
    }

    fn recycle_bin(&self, item: &Item) -> ItemReport {
        let root = item.targets.first().map(|t| t.path[..3].to_string()).unwrap_or_else(|| "C:\\".into());
        let r = win::empty_recycle_bin(&root);
        let left = win::recycle_bin_size(&root).min(item.size);
        let reasons = match r {
            Err(e) if left > 0 => vec![self.reason("other", format!("Windows said: {e}"), left)],
            _ => vec![],
        };
        report(item, left, reasons)
    }

    fn wsl(&self, item: &Item) -> ItemReport {
        let name = item.arg.clone().unwrap_or_default();
        run_tool("wsl", &["--terminate", &name]);
        let (ok, out) = run_tool("wsl", &["--unregister", &name]);
        let left = item.targets.first().and_then(|t| fs::metadata(&t.path).ok()).map(|m| m.len()).unwrap_or(0);
        let reasons = if ok || left == 0 {
            vec![]
        } else {
            vec![self.reason("other", format!("wsl said: {}", out.replace('\0', "").trim()), left)]
        };
        report(item, left, reasons)
    }

    pub fn clean_item(&self, item: &Item) -> ItemReport {
        match item.action {
            Action::Delete => self.delete_targets(item),
            Action::DockerPrune => self.docker(item),
            Action::HibernateOff => self.hibernate(item),
            Action::EmptyRecycleBin => self.recycle_bin(item),
            Action::WslUnregister => self.wsl(item),
        }
    }

    /// Moves every copy but the first to the Recycle Bin, after checking the first is still there.
    pub fn recycle_copies(&self, set: &DupSet) -> ItemReport {
        let extra = set.each * (set.copies.len() as u64 - 1);
        let mut rep = ItemReport {
            id: set.id.clone(),
            title: set.name.clone(),
            group: "Copies".into(),
            tier: 0,
            expected: extra,
            cleared: 0,
            left: extra,
            reasons: vec![],
            recycled: true,
        };
        if !Path::new(&set.copies[0].path).exists() {
            rep.reasons.push(self.reason("other", "The copy to keep has moved, so the others were left alone.".into(), extra));
            return rep;
        }
        let mut moved = 0;
        let mut failed = Vec::new();
        for c in &set.copies[1..] {
            match trash::delete(&c.path) {
                Ok(()) => moved += set.each,
                Err(e) => failed.push((c.path.clone(), e.to_string())),
            }
        }
        rep.cleared = moved;
        rep.left = extra - moved;
        if let Some((_, msg)) = failed.first() {
            let paths = failed.iter().map(|(p, _)| p.clone()).collect();
            rep.reasons.push(Reason { kind: "other".into(), text: format!("Could not move to the Recycle Bin: {msg}"), apps: vec![], paths, bytes: rep.left });
        }
        rep
    }
}

fn report(item: &Item, left: u64, reasons: Vec<Reason>) -> ItemReport {
    let left = left.min(item.size);
    ItemReport {
        id: item.id.clone(),
        title: item.title.clone(),
        group: item.group.clone(),
        tier: item.tier,
        expected: item.size,
        cleared: item.size - left,
        left,
        reasons: if left == 0 { vec![] } else { reasons },
        recycled: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::types::Target;

    #[test]
    fn docker_output_is_read() {
        assert_eq!(reclaimed("Deleted Images:\n...\nTotal reclaimed space: 8.277GB\n"), 8_277_000_000);
        assert_eq!(reclaimed("Total reclaimed space: 727.8MB"), 727_800_000);
        assert_eq!(reclaimed("Total:\t8.342GB"), 0);
    }

    #[test]
    fn a_tree_is_deleted_and_kept_names_stay() {
        let base = std::env::temp_dir().join(format!("spacey-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(base.join("cache").join("deep")).unwrap();
        fs::create_dir_all(base.join("cache").join("_Instances")).unwrap();
        fs::write(base.join("cache").join("deep").join("a.bin"), vec![0u8; 4096]).unwrap();
        fs::write(base.join("cache").join("_Instances").join("state.json"), b"{}").unwrap();
        let ro = base.join("cache").join("readonly.txt");
        fs::write(&ro, b"x").unwrap();
        let mut perm = fs::metadata(&ro).unwrap().permissions();
        perm.set_readonly(true);
        fs::set_permissions(&ro, perm).unwrap();
        let path = base.join("cache").to_string_lossy().to_string();
        let item = Item {
            id: "t".into(),
            tier: 1,
            group: "g".into(),
            title: "t".into(),
            note: String::new(),
            targets: vec![Target { path: path.clone(), size: 4097, contents_only: true, keep_prefix: Some("_".into()) }],
            size: 4097,
            newest: 0,
            action: Action::Delete,
            needs_admin: false,
            holds_data: false,
            arg: None,
        };
        let inv = Inventory::default();
        let c = Cleaner { inv: &inv, elevated: false, finishing: false };
        let r = c.clean_item(&item);
        assert_eq!(r.left, 0, "{:?}", r.reasons.iter().map(|x| &x.text).collect::<Vec<_>>());
        assert!(base.join("cache").join("_Instances").join("state.json").exists());
        assert!(!base.join("cache").join("deep").exists());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    #[cfg(windows)]
    fn a_locked_file_is_reported_in_use() {
        use std::os::windows::fs::OpenOptionsExt;
        let base = std::env::temp_dir().join(format!("spacey-lock-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let f = base.join("held.bin");
        fs::write(&f, vec![1u8; 2048]).unwrap();
        // Open without sharing delete, the way a running app holds a file.
        let _held = fs::OpenOptions::new().read(true).share_mode(1).open(&f).unwrap();
        let item = Item {
            id: "l".into(),
            tier: 1,
            group: "g".into(),
            title: "l".into(),
            note: String::new(),
            targets: vec![Target { path: base.to_string_lossy().to_string(), size: 2048, contents_only: false, keep_prefix: None }],
            size: 2048,
            newest: 0,
            action: Action::Delete,
            needs_admin: false,
            holds_data: false,
            arg: None,
        };
        let inv = Inventory::default();
        let r = Cleaner { inv: &inv, elevated: false, finishing: false }.clean_item(&item);
        assert_eq!(r.left, 2048);
        assert!(r.reasons.iter().any(|x| x.kind == "inUse"), "{:?}", r.reasons.iter().map(|x| &x.text).collect::<Vec<_>>());
        drop(_held);
        let _ = fs::remove_dir_all(&base);
    }
}
