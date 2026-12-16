//! Finishing as administrator. The app writes what is left to a job file, then starts a second
//! copy of itself through PowerShell with "Run as administrator". That copy clears the job
//! with the same engine, writes what happened beside the job, and exits.

use std::{fs, path::PathBuf, process::Command};

use serde::{Deserialize, Serialize};

use super::{
    clean::Cleaner,
    inventory,
    types::{Item, ItemReport},
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[derive(Serialize, Deserialize)]
pub struct Job {
    pub items: Vec<Item>,
    pub out: String,
}

fn job_dir() -> PathBuf {
    std::env::temp_dir().join("Strata")
}

pub fn write_job(items: Vec<Item>) -> Result<String, String> {
    let dir = job_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let job = dir.join(format!("finish-{stamp}.json"));
    let out = dir.join(format!("finish-{stamp}.result.json"));
    let body = Job { items, out: out.to_string_lossy().to_string() };
    fs::write(&job, serde_json::to_vec_pretty(&body).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(job.to_string_lossy().to_string())
}

fn exe() -> String {
    std::env::current_exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_else(|_| "strata.exe".into())
}

/// PowerShell's single quotes: a ' inside is written twice.
fn ps_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// What to paste into an administrator PowerShell to do the same by hand.
pub fn command_for(job: &str) -> String {
    format!("& {} --finish {}", ps_quote(&exe()), ps_quote(job))
}

/// Runs the job as administrator and waits. Windows asks the user first; saying no is an error.
pub fn run_elevated(job: &str) -> Result<Vec<ItemReport>, String> {
    let script = format!(
        "try {{ $p = Start-Process -FilePath {} -ArgumentList {} -Verb RunAs -Wait -PassThru -WindowStyle Hidden; exit $p.ExitCode }} catch {{ exit 1223 }}",
        ps_quote(&exe()),
        ps_quote(&format!("--finish \"{job}\"")),
    );
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script]);
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000);
    let status = cmd.status().map_err(|e| e.to_string())?;
    if status.code() == Some(1223) {
        return Err("cancelled".into());
    }
    read_result(job).ok_or_else(|| "The administrator pass did not report back.".into())
}

/// The file without a UTF-8 byte-order mark, which Windows tools like to add and JSON readers refuse.
fn read_json_bytes(path: &str) -> Option<Vec<u8>> {
    let mut bytes = fs::read(path).ok()?;
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        bytes.drain(..3);
    }
    Some(bytes)
}

pub fn read_result(job: &str) -> Option<Vec<ItemReport>> {
    let job: Job = serde_json::from_slice(&read_json_bytes(job)?).ok()?;
    serde_json::from_slice(&read_json_bytes(&job.out)?).ok()
}

/// The administrator copy's whole life: clear the job, write the outcome, exit.
pub fn finish_main(job_path: &str) -> i32 {
    let Some(bytes) = read_json_bytes(job_path) else { return 2 };
    let Ok(job) = serde_json::from_slice::<Job>(&bytes) else { return 3 };
    let inv = inventory::gather();
    let cleaner = Cleaner { inv: &inv, elevated: super::win::elevated(), finishing: true };
    let reports: Vec<ItemReport> = job.items.iter().map(|i| cleaner.clean_item(i)).collect();
    match serde_json::to_vec_pretty(&reports).map(|b| fs::write(&job.out, b)) {
        Ok(Ok(())) => 0,
        _ => 4,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quotes_survive_names_with_apostrophes() {
        assert_eq!(ps_quote(r"C:\Users\O'Brien\job.json"), r"'C:\Users\O''Brien\job.json'");
    }
}
