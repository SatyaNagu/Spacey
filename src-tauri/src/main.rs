// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    match args.get(1).map(|s| s.as_str()) {
        // The administrator copy that "Finish as admin" starts. It has no window.
        Some("--finish") if args.len() >= 3 => std::process::exit(strata_lib::finish(&args[2])),
        Some("--dump") => std::process::exit(strata_lib::dev_dump(&args[2..])),
        _ => strata_lib::run(),
    }
}
