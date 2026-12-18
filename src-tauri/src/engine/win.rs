//! The few system calls the engine needs: drives, admin rights, the Recycle Bin (the Trash on a Mac), and who holds a file.

use super::types::Drive;

#[cfg(windows)]
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Fixed drives with their size and free space.
#[cfg(windows)]
pub fn drives() -> Vec<Drive> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW};
    const DRIVE_FIXED: u32 = 3;
    let system = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into()).to_uppercase();
    let mask = unsafe { GetLogicalDrives() };
    let mut out = Vec::new();
    for i in 0..26u32 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let root = format!("{}:\\", (b'A' + i as u8) as char);
        let w = wide(&root);
        if unsafe { GetDriveTypeW(PCWSTR(w.as_ptr())) } != DRIVE_FIXED {
            continue;
        }
        let (mut free, mut total) = (0u64, 0u64);
        if unsafe { GetDiskFreeSpaceExW(PCWSTR(w.as_ptr()), None, Some(&mut total), Some(&mut free)) }.is_err() {
            continue;
        }
        let mut label = [0u16; 128];
        let _ = unsafe { GetVolumeInformationW(PCWSTR(w.as_ptr()), Some(&mut label), None, None, None, None) };
        let end = label.iter().position(|&c| c == 0).unwrap_or(0);
        out.push(Drive {
            system: root[..2] == system,
            label: String::from_utf16_lossy(&label[..end]),
            root,
            total,
            free,
        });
    }
    out
}

#[cfg(windows)]
pub fn free_space(root: &str) -> u64 {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let w = wide(root);
    let mut free = 0u64;
    let _ = unsafe { GetDiskFreeSpaceExW(PCWSTR(w.as_ptr()), None, None, Some(&mut free)) };
    free
}

/// True when this copy of the app runs as administrator.
#[cfg(windows)]
pub fn elevated() -> bool {
    use windows::Win32::Foundation::{CloseHandle, HANDLE};
    use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    unsafe {
        let mut token = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let mut info = TOKEN_ELEVATION::default();
        let mut len = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut info as *mut _ as *mut core::ffi::c_void),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(token);
        ok && info.TokenIsElevated != 0
    }
}

#[cfg(windows)]
pub fn recycle_bin_size(root: &str) -> u64 {
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    let w = wide(root);
    let mut info = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, ..Default::default() };
    match unsafe { SHQueryRecycleBinW(PCWSTR(w.as_ptr()), &mut info) } {
        Ok(()) => info.i64Size.max(0) as u64,
        Err(_) => 0,
    }
}

#[cfg(windows)]
pub fn empty_recycle_bin(root: &str) -> Result<(), String> {
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::{SHEmptyRecycleBinW, SHERB_NOCONFIRMATION, SHERB_NOPROGRESSUI, SHERB_NOSOUND};
    let w = wide(root);
    unsafe { SHEmptyRecycleBinW(None, PCWSTR(w.as_ptr()), SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND) }
        .map_err(|e| e.message().to_string())
}

/// The names of the apps holding any of these files open, from Windows' Restart Manager.
#[cfg(windows)]
pub fn who_holds(files: &[String]) -> Vec<String> {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::ERROR_MORE_DATA;
    use windows::Win32::System::RestartManager::{RmEndSession, RmGetList, RmRegisterResources, RmStartSession, CCH_RM_SESSION_KEY, RM_PROCESS_INFO};
    if files.is_empty() {
        return vec![];
    }
    unsafe {
        let mut session = 0u32;
        let mut key = [0u16; CCH_RM_SESSION_KEY as usize + 1];
        if RmStartSession(&mut session, None, PWSTR(key.as_mut_ptr())).is_err() {
            return vec![];
        }
        let wides: Vec<Vec<u16>> = files.iter().take(8).map(|f| wide(f)).collect();
        let ptrs: Vec<PCWSTR> = wides.iter().map(|w| PCWSTR(w.as_ptr())).collect();
        let mut names = Vec::new();
        if RmRegisterResources(session, Some(&ptrs), None, None).is_ok() {
            let mut needed = 0u32;
            let mut count = 0u32;
            let mut reasons = 0u32;
            let first = RmGetList(session, &mut needed, &mut count, None, &mut reasons);
            if first == ERROR_MORE_DATA && needed > 0 {
                let mut list = vec![RM_PROCESS_INFO::default(); needed as usize];
                count = needed;
                if RmGetList(session, &mut needed, &mut count, Some(list.as_mut_ptr()), &mut reasons).is_ok() {
                    for info in list.iter().take(count as usize) {
                        let end = info.strAppName.iter().position(|&c| c == 0).unwrap_or(info.strAppName.len());
                        let n = String::from_utf16_lossy(&info.strAppName[..end]);
                        if !n.is_empty() && !names.contains(&n) {
                            names.push(n);
                        }
                    }
                }
            }
        }
        let _ = RmEndSession(session);
        names
    }
}

// ---------- macOS (and other Unix systems) ----------

/// "df -kP" lines as (mount point, total bytes, free bytes).
#[cfg(not(windows))]
fn df(path: Option<&str>) -> Vec<(String, u64, u64)> {
    let mut cmd = std::process::Command::new("df");
    cmd.arg("-kP");
    if let Some(p) = path {
        cmd.arg(p);
    }
    let Ok(out) = cmd.output() else { return vec![] };
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .skip(1)
        .filter_map(|l| {
            let f: Vec<&str> = l.split_whitespace().collect();
            if f.len() < 6 {
                return None;
            }
            let total = f[1].parse::<u64>().ok()? * 1024;
            let free = f[3].parse::<u64>().ok()? * 1024;
            Some((f[5..].join(" "), total, free))
        })
        .collect()
}

/// The start-up disk and any other drives under /Volumes, with their size and free space.
#[cfg(not(windows))]
pub fn drives() -> Vec<Drive> {
    df(None)
        .into_iter()
        .filter(|(m, total, _)| *total > 0 && (m == "/" || m.starts_with("/Volumes/")))
        .map(|(m, total, free)| Drive {
            label: if m == "/" { "Macintosh HD".into() } else { m.trim_start_matches("/Volumes/").to_string() },
            system: m == "/",
            root: m,
            total,
            free,
        })
        .collect()
}
#[cfg(not(windows))]
pub fn free_space(root: &str) -> u64 {
    df(Some(root)).first().map(|d| d.2).unwrap_or(0)
}
#[cfg(not(windows))]
pub fn elevated() -> bool {
    std::process::Command::new("id")
        .arg("-u")
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim() == "0")
        .unwrap_or(false)
}

/// The Trash in your home folder: a Mac's Recycle Bin.
#[cfg(not(windows))]
fn trash_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".Trash"))
}
#[cfg(not(windows))]
pub fn recycle_bin_size(_root: &str) -> u64 {
    trash_dir().map(|t| super::walk::measure(&t).size).unwrap_or(0)
}
#[cfg(not(windows))]
pub fn empty_recycle_bin(_root: &str) -> Result<(), String> {
    let Some(t) = trash_dir() else { return Err("No home folder".into()) };
    let mut failed = 0;
    for e in std::fs::read_dir(&t).map_err(|e| e.to_string())?.flatten() {
        let p = e.path();
        let r = if p.is_dir() && !p.is_symlink() { std::fs::remove_dir_all(&p) } else { std::fs::remove_file(&p) };
        if r.is_err() {
            failed += 1;
        }
    }
    if failed == 0 { Ok(()) } else { Err(format!("{failed} things in the Trash could not be removed")) }
}

/// The names of the apps that have any of these files open, from "lsof".
#[cfg(not(windows))]
pub fn who_holds(files: &[String]) -> Vec<String> {
    if files.is_empty() {
        return vec![];
    }
    let Ok(out) = std::process::Command::new("lsof").arg("-Fc").arg("--").args(files.iter().take(64)).output() else { return vec![] };
    let mut names: Vec<String> = String::from_utf8_lossy(&out.stdout).lines().filter_map(|l| l.strip_prefix('c')).map(String::from).collect();
    names.sort();
    names.dedup();
    names
}
