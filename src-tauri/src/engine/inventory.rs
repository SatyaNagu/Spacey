//! What is installed and running on this PC, so the rules can tell a leftover from a live app.

use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use super::places::norm;

#[derive(Clone, Debug)]
pub struct Proc {
    pub name: String,
    /// Lowercase full path of the program.
    pub exe: String,
    /// Lowercase paths named on its command line.
    pub paths: Vec<String>,
}

#[derive(Clone, Debug, Default)]
pub struct Distro {
    pub name: String,
    pub disk: PathBuf,
}

#[derive(Default)]
pub struct Inventory {
    /// Installed programs' names, normalised ("visualstudiocode").
    pub apps: Vec<String>,
    /// Lowercase install folders of installed programs.
    pub install_dirs: Vec<String>,
    /// Store app names, lowercase ("spotifyab.spotifymusic").
    pub appx: Vec<String>,
    /// Lowercase program paths of every Windows service.
    pub services: Vec<String>,
    pub procs: Vec<Proc>,
    /// Installed games' names, normalised, from Steam, Epic and Xbox.
    pub games: Vec<String>,
    /// Single words that prove something on this PC uses a folder's name.
    pub tokens: HashSet<String>,
    pub unreal_installed: bool,
    pub distros: Vec<Distro>,
}

impl Inventory {
    pub fn has_app(&self, needle: &str) -> bool {
        let n = norm(needle);
        !n.is_empty() && (self.apps.iter().any(|a| a.contains(&n)) || self.appx.iter().any(|a| norm(a).contains(&n)))
    }

    pub fn has_game(&self, needle: &str) -> bool {
        let n = norm(needle);
        !n.is_empty() && (self.games.iter().any(|g| g.contains(&n)) || self.apps.iter().any(|a| a.contains(&n)))
    }

    /// True when anything installed, running or registered as a service uses this folder name.
    pub fn linked(&self, folder_name: &str, folder_path: &str) -> bool {
        let n = norm(folder_name);
        if n.len() < 3 {
            return true;
        }
        if self.tokens.contains(&n) {
            return true;
        }
        if self.apps.iter().any(|a| a.contains(&n) || (a.len() >= 5 && n.contains(a.as_str()))) {
            return true;
        }
        if self.appx.iter().any(|a| norm(a).contains(&n)) {
            return true;
        }
        let p = format!("{}\\", folder_path.trim_end_matches('\\').to_lowercase());
        self.install_dirs.iter().any(|d| d.starts_with(&p) || p.starts_with(&format!("{d}\\")))
            || self.services.iter().any(|s| s.starts_with(&p))
            || self.procs.iter().any(|x| x.exe.starts_with(&p))
    }
}

#[cfg(windows)]
fn read_uninstall(inv: &mut Inventory) {
    use winreg::{enums::*, RegKey};
    let roots = [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ];
    for (hive, path) in roots {
        let Ok(key) = RegKey::predef(hive).open_subkey(path) else { continue };
        for sub in key.enum_keys().flatten() {
            let Ok(k) = key.open_subkey(&sub) else { continue };
            let name: String = k.get_value("DisplayName").unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let publisher: String = k.get_value("Publisher").unwrap_or_default();
            inv.apps.push(norm(&name));
            // "Opera Software" as one word too, since that is how its folders are named.
            if norm(&publisher).len() >= 4 {
                inv.tokens.insert(norm(&publisher));
            }
            for w in name.split(|c: char| !c.is_alphanumeric()).chain(publisher.split(|c: char| !c.is_alphanumeric())) {
                let w = norm(w);
                if w.len() >= 4 {
                    inv.tokens.insert(w);
                }
            }
            for field in ["InstallLocation", "DisplayIcon", "UninstallString"] {
                let v: String = k.get_value(field).unwrap_or_default();
                if let Some(dir) = path_in(&v) {
                    // The folder holding the program; for an uninstaller deep inside, its parent too.
                    inv.install_dirs.push(dir.to_lowercase());
                }
            }
        }
    }
}

/// Pulls a folder out of a registry value such as `"C:\Apps\x\uninst.exe" /S` or `C:\Apps\x\app.exe,0`.
fn path_in(v: &str) -> Option<String> {
    let v = v.trim().trim_start_matches('"');
    if v.len() < 4 || v.as_bytes().get(1) != Some(&b':') {
        return None;
    }
    let end = v.find(['"', ',']).unwrap_or(v.len());
    let mut p = v[..end].trim().to_string();
    if let Some(i) = p.to_lowercase().find(".exe") {
        p.truncate(i + 4);
    }
    let path = Path::new(&p);
    let dir = if path.extension().is_some() { path.parent()? } else { path };
    let s = dir.to_string_lossy().trim_end_matches('\\').to_string();
    (s.len() > 3).then_some(s)
}

#[cfg(windows)]
fn read_appx(inv: &mut Inventory) {
    use winreg::{enums::*, RegKey};
    let path = r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages";
    if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(path) {
        for full in key.enum_keys().flatten() {
            // "SpotifyAB.SpotifyMusic_1.313.2972.0_x64__zpdnekdrzrea0" -> "spotifyab.spotifymusic"
            let name = full.split('_').next().unwrap_or(&full).to_lowercase();
            for part in name.split('.') {
                let w = norm(part);
                if w.len() >= 4 {
                    inv.tokens.insert(w);
                }
            }
            inv.appx.push(name);
        }
    }
}

#[cfg(windows)]
fn read_services(inv: &mut Inventory) {
    use winreg::{enums::*, RegKey};
    let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SYSTEM\CurrentControlSet\Services") else { return };
    for sub in key.enum_keys().flatten() {
        let Ok(k) = key.open_subkey(&sub) else { continue };
        let image: String = k.get_value("ImagePath").unwrap_or_default();
        let image = image.trim_start_matches(r"\??\");
        if let Some(dir) = path_in(image) {
            // A running service vouches for its folder's name wherever else that name appears (ProgramData too).
            if !dir.to_lowercase().starts_with(r"c:\windows") {
                if let Some(name) = Path::new(&dir).file_name() {
                    let w = norm(&name.to_string_lossy());
                    if w.len() >= 4 {
                        inv.tokens.insert(w);
                    }
                }
            }
            inv.services.push(format!("{}\\", dir.to_lowercase()));
        }
    }
}

#[cfg(windows)]
fn read_processes(inv: &mut Inventory) {
    use sysinfo::{ProcessRefreshKind, RefreshKind, System, UpdateKind};
    let sys = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing().with_exe(UpdateKind::Always).with_cmd(UpdateKind::Always)),
    );
    for p in sys.processes().values() {
        let Some(exe) = p.exe() else { continue };
        let exe_l = exe.to_string_lossy().to_lowercase();
        if exe_l.starts_with(r"c:\windows\") {
            continue;
        }
        let paths = p
            .cmd()
            .iter()
            .map(|a| a.to_string_lossy().trim_matches('"').to_lowercase())
            .filter(|a| a.len() > 3 && a.as_bytes().get(1) == Some(&b':'))
            .map(|a| tidy(&a))
            .collect();
        if let Some(folder) = exe.parent().and_then(|d| d.file_name()) {
            let w = norm(&folder.to_string_lossy());
            if w.len() >= 4 {
                inv.tokens.insert(w);
            }
        }
        inv.procs.push(Proc { name: p.name().to_string_lossy().trim_end_matches(".exe").to_string(), exe: exe_l, paths });
    }
}

/// Folds "a\b\..\c" into "a\c" so a path on a command line can be compared.
#[cfg_attr(not(windows), allow(dead_code))]
fn tidy(p: &str) -> String {
    let mut out: Vec<&str> = Vec::new();
    for part in p.split(['\\', '/']) {
        match part {
            "." | "" => {}
            ".." => {
                out.pop();
            }
            _ => out.push(part),
        }
    }
    out.join("\\")
}

#[cfg(windows)]
fn read_games(inv: &mut Inventory) {
    use winreg::{enums::*, RegKey};
    // Steam: every library listed in libraryfolders.vdf.
    let steam: Option<String> = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Valve\Steam")
        .and_then(|k| k.get_value("SteamPath"))
        .ok();
    if let Some(steam) = steam {
        let vdf = Path::new(&steam).join("steamapps").join("libraryfolders.vdf");
        let mut libs = vec![PathBuf::from(&steam)];
        if let Ok(text) = fs::read_to_string(vdf) {
            for line in text.lines() {
                let l = line.trim();
                if l.starts_with("\"path\"") {
                    if let Some(v) = l.split('"').nth(3) {
                        libs.push(PathBuf::from(v.replace("\\\\", "\\")));
                    }
                }
            }
        }
        for lib in libs {
            if let Ok(rd) = fs::read_dir(lib.join("steamapps").join("common")) {
                inv.games.extend(rd.flatten().map(|e| norm(&e.file_name().to_string_lossy())));
            }
        }
    }
    // Epic: one manifest per installed game.
    if let Ok(rd) = fs::read_dir(r"C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests") {
        for e in rd.flatten() {
            if let Ok(text) = fs::read_to_string(e.path()) {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) {
                    let place = v["InstallLocation"].as_str().unwrap_or_default();
                    if Path::new(place).exists() {
                        inv.games.push(norm(v["DisplayName"].as_str().unwrap_or_default()));
                    }
                }
            }
        }
    }
    // Xbox and Game Pass: X:\XboxGames\<game> on any drive.
    for letter in b'C'..=b'Z' {
        let dir = format!("{}:\\XboxGames", letter as char);
        if let Ok(rd) = fs::read_dir(&dir) {
            inv.games.extend(rd.flatten().map(|e| norm(&e.file_name().to_string_lossy())));
        }
    }
    // Unreal Engine versions installed through the Epic launcher.
    if let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(r"SOFTWARE\EpicGames\Unreal Engine") {
        for v in k.enum_keys().flatten() {
            let dir: String = k.open_subkey(&v).and_then(|s| s.get_value("InstalledDirectory")).unwrap_or_default();
            if Path::new(&dir).join(r"Engine\Binaries\Win64\UnrealEditor.exe").exists()
                || Path::new(&dir).join(r"Engine\Binaries\Win64\UE4Editor.exe").exists()
            {
                inv.unreal_installed = true;
            }
        }
    }
}

#[cfg(windows)]
fn read_distros(inv: &mut Inventory) {
    use winreg::{enums::*, RegKey};
    let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Lxss") else { return };
    for sub in k.enum_keys().flatten() {
        let Ok(d) = k.open_subkey(&sub) else { continue };
        let name: String = d.get_value("DistributionName").unwrap_or_default();
        let base: String = d.get_value("BasePath").unwrap_or_default();
        let base = base.trim_start_matches(r"\\?\");
        let disk = Path::new(base).join("ext4.vhdx");
        if !name.is_empty() {
            inv.distros.push(Distro { name, disk });
        }
    }
}

/// Tools on the PATH (Chocolatey, Flutter, platform-tools) are in use even without an installer entry.
fn read_path(inv: &mut Inventory) {
    #[cfg_attr(not(windows), allow(unused_mut))]
    let mut path = std::env::var("PATH").unwrap_or_default();
    #[cfg(windows)]
    {
        use winreg::{enums::*, RegKey};
        let user: String = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Environment").and_then(|k| k.get_value("Path")).unwrap_or_default();
        path.push(';');
        path.push_str(&user);
    }
    // PATH is split with ";" on Windows and ":" on a Mac.
    let sep = if cfg!(windows) { ';' } else { ':' };
    for dir in path.split(sep).map(|d| d.trim().trim_end_matches('\\')).filter(|d| d.len() > 3) {
        inv.install_dirs.push(dir.to_lowercase());
    }
}

pub fn gather() -> Inventory {
    let mut inv = Inventory::default();
    read_path(&mut inv);
    #[cfg(windows)]
    {
        read_uninstall(&mut inv);
        read_appx(&mut inv);
        read_services(&mut inv);
        read_processes(&mut inv);
        read_games(&mut inv);
        read_distros(&mut inv);
    }
    inv.install_dirs.sort();
    inv.install_dirs.dedup();
    inv
}

// Both tests read Windows paths.
#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn registry_values_become_folders() {
        assert_eq!(path_in(r#""C:\Program Files\Foo\uninst.exe" /S"#).as_deref(), Some(r"C:\Program Files\Foo"));
        assert_eq!(path_in(r"C:\Apps\Bar\bar.exe,0").as_deref(), Some(r"C:\Apps\Bar"));
        assert_eq!(path_in(r"C:\Apps\Baz\").as_deref(), Some(r"C:\Apps\Baz"));
        assert_eq!(path_in("MsiExec.exe /X{123}"), None);
    }

    #[test]
    #[cfg(windows)]
    fn command_line_paths_are_tidied() {
        assert_eq!(tidy(r"c:\a\npm-cache\_npx\590b\node_modules\.bin\..\@x\dist\index.js"), r"c:\a\npm-cache\_npx\590b\node_modules\@x\dist\index.js");
    }
}
