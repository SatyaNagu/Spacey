//! What the engine hands to the page. Field names are camelCase on the wire.

use serde::{Deserialize, Serialize};

/// One folder or file that an item would remove.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub path: String,
    pub size: u64,
    /// Remove what is inside, keep the folder itself (Temp, caches that apps expect to exist).
    #[serde(default)]
    pub contents_only: bool,
    /// Names inside that stay, such as the "_Instances" record Visual Studio needs to update itself.
    #[serde(default)]
    pub keep_prefix: Option<String>,
}

/// How an item is cleared. Most are deleted; a few need a tool that knows how.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Delete,
    /// Prune unused images, containers and build cache, then shrink the disk file as admin.
    DockerPrune,
    /// `powercfg /hibernate off` removes hiberfil.sys.
    HibernateOff,
    EmptyRecycleBin,
    /// `wsl --unregister <name>` removes a Linux distro and its disk.
    WslUnregister,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    /// 1 safe, 2 safe with a side effect, 3 the user's call.
    pub tier: u8,
    /// The numbered row this item belongs to, such as "GPU shader caches".
    pub group: String,
    /// What it is, in a few words: "Cursor", "NVIDIA DirectX cache".
    pub title: String,
    /// One plain sentence: why it can go, or what deleting it costs.
    pub note: String,
    pub targets: Vec<Target>,
    pub size: u64,
    /// When anything inside last changed, in seconds since 1970. 0 when unknown.
    pub newest: i64,
    pub action: Action,
    /// True when Windows will only let an administrator remove it.
    pub needs_admin: bool,
    /// True when it may hold the user's own saves or databases.
    pub holds_data: bool,
    /// The distro name for WSL, the disk path for Docker.
    #[serde(default)]
    pub arg: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Copy {
    pub path: String,
    pub modified: i64,
}

/// Two or more files, or folders, with exactly the same contents.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DupSet {
    pub id: String,
    pub folder: bool,
    pub name: String,
    /// The size of one copy.
    pub each: u64,
    /// The copy to keep comes first.
    pub copies: Vec<Copy>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    pub root: String,
    pub label: String,
    pub total: u64,
    pub free: u64,
    pub system: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub root: String,
    pub total: u64,
    pub free: u64,
    /// Bytes the scan could read and count.
    pub counted: u64,
    pub files: u64,
    /// Folders Windows would not let a normal user look inside.
    pub unreadable: u64,
    pub items: Vec<Item>,
    pub took_ms: u64,
    pub elevated: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    /// "scan", "copies" or "clean".
    pub phase: String,
    pub done: u64,
    pub total: u64,
    pub label: String,
}

/// Why something was not cleared.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Reason {
    /// "admin", "inUse", "docker", "kept" (left on purpose), "cancelled" or "other".
    pub kind: String,
    pub text: String,
    #[serde(default)]
    pub apps: Vec<String>,
    #[serde(default)]
    pub paths: Vec<String>,
    pub bytes: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ItemReport {
    pub id: String,
    pub title: String,
    pub group: String,
    pub tier: u8,
    pub expected: u64,
    pub cleared: u64,
    pub left: u64,
    pub reasons: Vec<Reason>,
    /// Copies are moved to the Recycle Bin rather than deleted.
    #[serde(default)]
    pub recycled: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub expected: u64,
    pub cleared: u64,
    pub left: u64,
    /// Bytes of copies now in the Recycle Bin.
    pub recycled: u64,
    pub free_before: u64,
    pub free_after: u64,
    pub items: Vec<ItemReport>,
    /// True when something left over would go if run as administrator.
    pub admin_can_finish: bool,
    /// What to paste into an administrator PowerShell to finish by hand.
    pub finish_command: Option<String>,
    /// Set when the administrator pass has already run.
    #[serde(default)]
    pub finished_as_admin: bool,
}
