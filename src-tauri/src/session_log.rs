//! The IDE's session log (Tools > Options > General, Keep a log of each session): one text file a session in the app's log
//! folder (`sessions`), with what the IDE did (runs, breaks, errors, Ask AI requests and Debug logs). Only the newest few are
//! kept: starting a session deletes the oldest. Main window only (capabilities/default.json).

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, Runtime, State};

/// A file stops growing at this size (a runaway loop must not fill the disk); a last line says so.
const MAX_BYTES: u64 = 20 * 1024 * 1024;

/// The file of this session, once started.
#[derive(Default)]
pub struct SessionLog(pub Mutex<Option<PathBuf>>);

fn folder<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
  Ok(app.path().app_log_dir().map_err(|e| format!("no log folder: {e}"))?.join("sessions"))
}

/// `session-<stamp>.log`; the stamp (the frontend's local time, `20261206-114800`) is digits and dashes only.
fn file_name(stamp: &str) -> Result<String, String> {
  if stamp.is_empty() || stamp.len() > 40 || !stamp.chars().all(|c| c.is_ascii_digit() || c == '-') {
    return Err("bad session stamp".into());
  }
  Ok(format!("session-{stamp}.log"))
}

/// Deletes the oldest session logs in `dir` so that `keep` of them are left (names sort by time).
pub fn prune(dir: &Path, keep: usize) -> Result<(), String> {
  let mut logs: Vec<PathBuf> = match std::fs::read_dir(dir) {
    Ok(rd) => rd
      .filter_map(|e| e.ok().map(|e| e.path()))
      .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("session-") && n.ends_with(".log")))
      .collect(),
    Err(_) => return Ok(()),
  };
  logs.sort();
  let extra = logs.len().saturating_sub(keep);
  for p in &logs[..extra] {
    let _ = std::fs::remove_file(p);
  }
  Ok(())
}

/// Starts a new file in `dir` after deleting the oldest so that `keep` files are there with it, and returns its path.
pub fn start_in(dir: &Path, stamp: &str, keep: usize) -> Result<PathBuf, String> {
  std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
  let file = dir.join(file_name(stamp)?);
  prune(dir, keep.max(1) - 1)?;
  std::fs::write(&file, b"").map_err(|e| format!("{}: {e}", file.display()))?;
  Ok(file)
}

/// Appends `text` to `file`, up to MAX_BYTES.
pub fn append(file: &Path, text: &str) -> Result<(), String> {
  let size = std::fs::metadata(file).map(|m| m.len()).unwrap_or(0);
  if size >= MAX_BYTES {
    return Ok(());
  }
  let mut f = std::fs::OpenOptions::new().create(true).append(true).open(file).map_err(|e| format!("{}: {e}", file.display()))?;
  if size + text.len() as u64 >= MAX_BYTES {
    // what fits, then the marker: the file ends at or past MAX_BYTES, so nothing is ever written after the marker
    let mut cut = (MAX_BYTES - size) as usize;
    while !text.is_char_boundary(cut) {
      cut -= 1;
    }
    let full = format!("{}\n[the log is full ({} MB); nothing more is written this session]\n", &text[..cut], MAX_BYTES / 1024 / 1024);
    return f.write_all(full.as_bytes()).map_err(|e| format!("{}: {e}", file.display()));
  }
  f.write_all(text.as_bytes()).map_err(|e| format!("{}: {e}", file.display()))
}

/// Starts this session's log (keeping `keep` files with it) and returns the file's path.
#[tauri::command]
pub async fn session_log_start<R: Runtime>(app: AppHandle<R>, log: State<'_, SessionLog>, stamp: String, keep: u32) -> Result<String, String> {
  let dir = folder(&app)?;
  let file = crate::io_util::off_main(move || start_in(&dir, &stamp, keep.clamp(1, 20) as usize)).await?;
  let path = file.to_string_lossy().into_owned();
  if let Ok(mut cur) = log.0.lock() {
    *cur = Some(file);
  }
  Ok(path)
}

/// Appends to this session's log; nothing when it was not started (or was stopped).
#[tauri::command]
pub async fn session_log_append(log: State<'_, SessionLog>, text: String) -> Result<(), String> {
  let Some(file) = log.0.lock().ok().and_then(|c| c.clone()) else { return Ok(()) };
  crate::io_util::off_main(move || append(&file, &text)).await
}

/// Stops writing this session's log (the option was turned off).
#[tauri::command]
pub fn session_log_stop(log: State<'_, SessionLog>) {
  if let Ok(mut cur) = log.0.lock() {
    *cur = None;
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn keeps_the_newest_and_deletes_the_oldest() {
    let dir = tempfile::tempdir().unwrap();
    for s in ["20261201-100000", "20261202-100000", "20261203-100000", "20261204-100000", "20261205-100000"] {
      start_in(dir.path(), s, 4).unwrap();
    }
    std::fs::write(dir.path().join("other.txt"), "x").unwrap();
    let f = start_in(dir.path(), "20261206-100000", 4).unwrap();
    append(&f, "hello\n").unwrap();
    let mut names: Vec<String> = std::fs::read_dir(dir.path()).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
    names.sort();
    assert_eq!(names, ["other.txt", "session-20261203-100000.log", "session-20261204-100000.log", "session-20261205-100000.log", "session-20261206-100000.log"]);
    assert_eq!(std::fs::read_to_string(f).unwrap(), "hello\n");
  }

  #[test]
  fn the_stamp_cannot_name_another_file() {
    let dir = tempfile::tempdir().unwrap();
    assert!(start_in(dir.path(), "../x", 4).is_err());
    assert!(start_in(dir.path(), "", 4).is_err());
    assert!(start_in(dir.path(), "2026a", 4).is_err());
  }

  #[test]
  fn a_full_log_stops_growing() {
    let dir = tempfile::tempdir().unwrap();
    let f = dir.path().join("session-1.log");
    std::fs::write(&f, vec![b'x'; (MAX_BYTES - 10) as usize]).unwrap();
    append(&f, "a line that does not fit\n").unwrap();
    append(&f, "another\n").unwrap();
    let text = std::fs::read_to_string(&f).unwrap();
    assert!(text.ends_with("nothing more is written this session]\n"));
    assert!(!text.contains("another"));
  }

  /// A batch that crosses the cap well below it must not leave room for later lines after the "full" marker.
  #[test]
  fn nothing_follows_the_full_marker() {
    let dir = tempfile::tempdir().unwrap();
    let f = dir.path().join("session-2.log");
    std::fs::write(&f, vec![b'x'; (MAX_BYTES - 1000) as usize]).unwrap();
    append(&f, &"ø".repeat(1000)).unwrap();
    append(&f, "later\n").unwrap();
    let text = std::fs::read_to_string(&f).unwrap();
    assert!(text.ends_with("nothing more is written this session]\n"));
    assert!(!text.contains("later"));
    assert!(std::fs::metadata(&f).unwrap().len() >= MAX_BYTES);
  }
}
