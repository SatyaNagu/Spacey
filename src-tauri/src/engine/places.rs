//! The well-known folders of a drive, so rules can be written as "{L}\NVIDIA\DXCache".

use std::{
    env,
    path::{Path, PathBuf},
};

#[derive(Clone, Debug)]
pub struct Places {
    /// "C:\".
    pub root: PathBuf,
    pub user_name: String,
    /// Present only when the user's profile is on this drive.
    pub user: Option<PathBuf>,
    pub local: Option<PathBuf>,
    pub roaming: Option<PathBuf>,
    pub locallow: Option<PathBuf>,
    pub downloads: Option<PathBuf>,
    pub public: Option<PathBuf>,
    pub program_data: Option<PathBuf>,
    pub program_files: Option<PathBuf>,
    pub program_files_x86: Option<PathBuf>,
    pub windows: Option<PathBuf>,
    /// A Mac's ~/Library, where apps keep their caches and support files.
    pub library: Option<PathBuf>,
}

fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name).map(PathBuf::from).filter(|p| !p.as_os_str().is_empty())
}

/// Keeps a folder only if it is on the drive being looked at.
fn on(root: &Path, p: Option<PathBuf>) -> Option<PathBuf> {
    let p = p?;
    let r = root.to_string_lossy().to_lowercase();
    p.to_string_lossy().to_lowercase().starts_with(&r).then_some(p)
}

impl Places {
    /// The real folders of this PC, limited to the drive at `root` ("C:\").
    #[cfg(windows)]
    pub fn for_drive(root: &Path) -> Places {
        let user = env_path("USERPROFILE");
        let downloads = user.as_ref().map(|u| u.join("Downloads"));
        let locallow = user.as_ref().map(|u| u.join("AppData").join("LocalLow"));
        Places {
            root: root.to_path_buf(),
            user_name: env::var("USERNAME").unwrap_or_default(),
            user: on(root, user),
            local: on(root, env_path("LOCALAPPDATA")),
            roaming: on(root, env_path("APPDATA")),
            locallow: on(root, locallow),
            downloads: on(root, downloads),
            public: on(root, env_path("PUBLIC")),
            program_data: on(root, env_path("ProgramData")),
            program_files: on(root, env_path("ProgramW6432").or_else(|| env_path("ProgramFiles"))),
            program_files_x86: on(root, env_path("ProgramFiles(x86)")),
            windows: on(root, env_path("SystemRoot")),
            library: None,
        }
    }

    /// The real folders of this Mac, limited to the drive at `root` ("/").
    #[cfg(not(windows))]
    pub fn for_drive(root: &Path) -> Places {
        let home = env_path("HOME");
        Places {
            root: root.to_path_buf(),
            user_name: env::var("USER").unwrap_or_default(),
            downloads: on(root, home.as_ref().map(|h| h.join("Downloads"))),
            library: on(root, home.as_ref().map(|h| h.join("Library"))),
            user: on(root, home),
            local: None,
            roaming: None,
            locallow: None,
            public: None,
            program_data: None,
            program_files: None,
            program_files_x86: None,
            windows: None,
        }
    }

    /// A made-up drive inside a scratch folder, laid out like a real one. Used to test
    /// cleaning without touching anything real.
    pub fn scratch(root: &Path, user_name: &str) -> Places {
        let user = root.join("Users").join(user_name);
        Places {
            root: root.to_path_buf(),
            user_name: user_name.into(),
            local: Some(user.join("AppData").join("Local")),
            roaming: Some(user.join("AppData").join("Roaming")),
            locallow: Some(user.join("AppData").join("LocalLow")),
            downloads: Some(user.join("Downloads")),
            public: Some(root.join("Users").join("Public")),
            program_data: Some(root.join("ProgramData")),
            program_files: Some(root.join("Program Files")),
            program_files_x86: Some(root.join("Program Files (x86)")),
            windows: Some(root.join("Windows")),
            library: None,
            user: Some(user),
        }
    }

    /// "{L}\NVIDIA\DXCache" becomes the real path, or None if that place is not on this drive.
    pub fn expand(&self, pattern: &str) -> Option<String> {
        let (key, rest) = match pattern.find('}') {
            Some(end) if pattern.starts_with('{') => (&pattern[1..end], &pattern[end + 1..]),
            _ => return Some(pattern.to_string()),
        };
        let base = match key {
            "ROOT" => Some(self.root.clone()),
            "U" => self.user.clone(),
            "L" => self.local.clone(),
            "R" => self.roaming.clone(),
            "LL" => self.locallow.clone(),
            "DL" => self.downloads.clone(),
            "PUB" => self.public.clone(),
            "PD" => self.program_data.clone(),
            "PF" => self.program_files.clone(),
            "PF86" => self.program_files_x86.clone(),
            "WIN" => self.windows.clone(),
            "LIB" => self.library.clone(),
            "USERNAME" => return Some(pattern.replace("{USERNAME}", &self.user_name)),
            _ => None,
        }?;
        let base = base.to_string_lossy().trim_end_matches('\\').to_string();
        let rest = rest.replace("{USERNAME}", &self.user_name);
        // Rules are written with "\\"; a Mac's folders are joined with "/".
        #[cfg(not(windows))]
        let rest = rest.replace('\\', "/");
        Some(format!("{base}{rest}"))
    }

    /// Folders where only an administrator may delete.
    pub fn protected(&self, path: &str) -> bool {
        let p = path.to_lowercase();
        // A Mac's system folders.
        if cfg!(not(windows)) {
            return ["/system/", "/library/", "/applications/", "/private/", "/usr/", "/bin/", "/sbin/"].iter().any(|b| p.starts_with(b));
        }
        let under = |base: &Option<PathBuf>| {
            base.as_ref()
                .map(|b| p.starts_with(&format!("{}\\", b.to_string_lossy().to_lowercase().trim_end_matches('\\'))))
                .unwrap_or(false)
        };
        if under(&self.program_files) || under(&self.program_files_x86) || under(&self.windows) {
            return true;
        }
        // ProgramData is mixed: many app folders there are writable, but not all. The report
        // tells the truth afterwards; this only decides whether to warn up front.
        if under(&self.program_data) {
            return true;
        }
        // A file straight on the drive root, such as hiberfil.sys.
        let root = self.root.to_string_lossy().to_lowercase();
        p.strip_prefix(&root).map(|rest| !rest.contains('\\') && rest.contains('.')).unwrap_or(false)
    }
}

/// Lowercase letters and digits only: "Battle.net" and "battlenet" are the same name.
pub fn norm(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(|c| c.to_lowercase()).collect()
}

/// Case-insensitive match where `*` stands for any run of letters.
pub fn wild_match(pattern: &str, name: &str) -> bool {
    let p = pattern.to_lowercase();
    let n = name.to_lowercase();
    if !p.contains('*') {
        return p == n;
    }
    let parts: Vec<&str> = p.split('*').collect();
    let mut pos = 0usize;
    for (i, part) in parts.iter().enumerate() {
        if part.is_empty() {
            continue;
        }
        match n[pos..].find(part) {
            Some(found) => {
                if i == 0 && found != 0 {
                    return false;
                }
                pos += found + part.len();
            }
            None => return false,
        }
    }
    parts.last().map(|last| last.is_empty() || n.ends_with(last)).unwrap_or(true)
}

/// Every existing path that matches a pattern with `*` in any of its parts.
pub fn glob(pattern: &str) -> Vec<PathBuf> {
    let sep = std::path::MAIN_SEPARATOR;
    let mut parts = pattern.split(sep);
    let first = match parts.next() {
        Some(f) => f,
        None => return vec![],
    };
    // "C:" becomes "C:\\" on Windows; on a Mac the empty part before the first "/" becomes "/".
    let mut current: Vec<PathBuf> = vec![PathBuf::from(format!("{first}{sep}"))];
    for part in parts {
        if part.is_empty() {
            continue;
        }
        let mut next = Vec::new();
        for dir in &current {
            if part.contains('*') {
                if let Ok(rd) = std::fs::read_dir(dir) {
                    for e in rd.flatten() {
                        if wild_match(part, &e.file_name().to_string_lossy()) {
                            next.push(e.path());
                        }
                    }
                }
            } else {
                let p = dir.join(part);
                if p.exists() {
                    next.push(p);
                }
            }
        }
        current = next;
        if current.is_empty() {
            break;
        }
    }
    current
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wildcards_match_names() {
        assert!(wild_match("AndroidStudio*", "AndroidStudio2025.2.3"));
        assert!(wild_match("*-updater", "notion-updater"));
        assert!(!wild_match("*-updater", "notion-updater-old"));
        assert!(wild_match("webcache*", "webcache_4430"));
        assert!(!wild_match("Profile *", "Default"));
        assert!(wild_match("Tableau Prep Builder*", "tableau prep builder 2026.2.2"));
    }

    #[test]
    fn names_are_normalised() {
        assert_eq!(norm("Battle.net"), "battlenet");
        assert_eq!(norm("Neo4j Desktop 2"), "neo4jdesktop2");
    }
}
