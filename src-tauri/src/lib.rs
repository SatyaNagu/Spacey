//! The desktop shell. The page draws everything; this side reads the drive, sorts it into tiers,
//! cleans what the user picked and reports back, because a page cannot touch the disk.

mod engine;

use std::{
    path::PathBuf,
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};

use engine::{
    places::Places,
    types::{Drive, DupSet, Item, ItemReport, Progress, Report, ScanResult},
    Session,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Default)]
struct Shared {
    session: Mutex<Option<Session>>,
    cancel: AtomicBool,
    job: Mutex<Option<String>>,
}

type St<'a> = State<'a, Arc<Shared>>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Current {
    items: Vec<Item>,
    dupes: Vec<DupSet>,
    free: u64,
}

#[tauri::command]
fn drives() -> Vec<Drive> {
    engine::win::drives()
}

#[tauri::command]
async fn scan(app: AppHandle, state: St<'_>, root: String) -> Result<ScanResult, String> {
    let shared = state.inner().clone();
    shared.cancel.store(false, Ordering::Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let places = Places::for_drive(&PathBuf::from(&root));
        let emit = |p: Progress| {
            let _ = app.emit("progress", p);
        };
        let (result, session) = engine::scan(places, &emit, &shared.cancel);
        *shared.session.lock().unwrap() = Some(session);
        *shared.job.lock().unwrap() = None;
        result
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn cancel(state: St<'_>) {
    state.cancel.store(true, Ordering::Relaxed);
}

#[tauri::command]
async fn find_copies(app: AppHandle, state: St<'_>) -> Result<Vec<DupSet>, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.session.lock().unwrap();
        let Some(s) = guard.as_mut() else { return Err("Scan a drive first.".to_string()) };
        let emit = |p: Progress| {
            let _ = app.emit("progress", p);
        };
        Ok(engine::copies(s, &emit, &shared.cancel))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn clean(app: AppHandle, state: St<'_>, ids: Vec<String>, copy_ids: Vec<String>) -> Result<Report, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.session.lock().unwrap();
        let Some(s) = guard.as_mut() else { return Err("Scan a drive first.".to_string()) };
        let on_item = |p: Progress, r: &ItemReport| {
            let _ = app.emit("progress", p);
            let _ = app.emit("item-done", r.clone());
        };
        let mut report = engine::clean(s, &ids, &copy_ids, &on_item);
        if report.admin_can_finish {
            let job = engine::elevate::write_job(engine::admin_leftovers(s))?;
            report.finish_command = Some(engine::elevate::command_for(&job));
            s.report = Some(report.clone());
            *shared.job.lock().unwrap() = Some(job);
        }
        Ok(report)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Runs the leftovers as administrator. Windows shows its own prompt; "cancelled" if the user says no.
#[tauri::command]
async fn finish_as_admin(state: St<'_>) -> Result<Report, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let job = shared.job.lock().unwrap().clone().ok_or("Nothing needs admin permission right now.")?;
        let results = engine::elevate::run_elevated(&job)?;
        let mut guard = shared.session.lock().unwrap();
        let s = guard.as_mut().ok_or("Scan a drive first.")?;
        let report = engine::merge_finish(s, results);
        *shared.job.lock().unwrap() = None;
        Ok(report)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Reads back what someone finished by hand in an administrator PowerShell.
#[tauri::command]
fn check_finished(state: St<'_>) -> Option<Report> {
    let job = state.job.lock().unwrap().clone()?;
    let results = engine::elevate::read_result(&job)?;
    let mut guard = state.session.lock().unwrap();
    let report = engine::merge_finish(guard.as_mut()?, results);
    *state.job.lock().unwrap() = None;
    Some(report)
}

#[tauri::command]
fn current(state: St<'_>) -> Option<Current> {
    let guard = state.session.lock().unwrap();
    let s = guard.as_ref()?;
    let free = engine::win::free_space(&s.places.root.to_string_lossy());
    Some(Current { items: s.items.clone(), dupes: s.dupes.clone(), free })
}

/// Shows a path in File Explorer.
#[tauri::command]
fn reveal(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("It is not there any more.".into());
    }
    #[cfg(windows)]
    Command::new("explorer").arg("/select,").arg(&p).spawn().map_err(|e| e.to_string())?;
    // On a Mac, Finder opens with the thing selected.
    #[cfg(not(windows))]
    Command::new("open").arg("-R").arg(&p).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

/// The administrator copy started by "Finish as admin".
pub fn finish(job: &str) -> i32 {
    engine::elevate::finish_main(job)
}

/// `spacey --dump <root> <out.json> [user]` scans without a window and writes what it found.
/// With a user name, `root` is a made-up drive laid out like a real one. For testing.
pub fn dev_dump(args: &[String]) -> i32 {
    let (Some(root), Some(out)) = (args.first(), args.get(1)) else {
        eprintln!("spacey --dump <root> <out.json> [scratch-user]");
        return 1;
    };
    let places = match args.get(2) {
        Some(user) => Places::scratch(&PathBuf::from(root), user),
        None => Places::for_drive(&PathBuf::from(root)),
    };
    let cancel = AtomicBool::new(false);
    let quiet = |_p: Progress| {};
    let (result, mut session) = engine::scan(places, &quiet, &cancel);
    let dupes = engine::copies(&mut session, &quiet, &cancel);
    let mut report = None;
    // `--dump <scratch> <out> <user> clean` also cleans everything it found in the made-up drive.
    if args.get(2).is_some() && args.get(3).map(|s| s.as_str()) == Some("clean") {
        // Only plain deletes, and only inside the made-up drive. Copies would go to the real Recycle Bin, so they stay.
        let inside = root.to_lowercase();
        let ids: Vec<String> = session
            .items
            .iter()
            .filter(|i| i.action == engine::types::Action::Delete && i.targets.iter().all(|t| t.path.to_lowercase().starts_with(&inside)))
            .map(|i| i.id.clone())
            .collect();
        let none = |_p: Progress, _r: &ItemReport| {};
        report = Some(engine::clean(&mut session, &ids, &[], &none));
    }
    let body = serde_json::json!({ "result": result, "dupes": dupes, "report": report });
    match std::fs::write(out, serde_json::to_vec_pretty(&body).unwrap_or_default()) {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("{e}");
            1
        }
    }
}

pub fn run() {
    tauri::Builder::default()
        // A second launch brings the window that is already open to the front.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(Arc::new(Shared::default()))
        .invoke_handler(tauri::generate_handler![drives, scan, cancel, find_copies, clean, finish_as_admin, check_finished, current, reveal])
        .run(tauri::generate_context!())
        .expect("Spacey could not start");
}
