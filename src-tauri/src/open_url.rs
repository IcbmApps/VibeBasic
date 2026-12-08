// Opening a web link in the user's browser (the links of Get Started with AI). Only plain https links: no other scheme, and no
// whitespace, quotes, angle brackets or cmd's ^ & | % , so the link cannot reach the shell as anything but one argument.
use std::process::Command;

fn check(url: &str) -> Result<(), String> {
  let rest = url.strip_prefix("https://").ok_or_else(|| format!("Not a web link: {url}"))?;
  if rest.is_empty() || rest.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '<' | '>' | '^' | '&' | '|' | '`' | '%')) {
    return Err(format!("Not a web link: {url}"));
  }
  Ok(())
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
  check(&url)?;
  #[cfg(target_os = "macos")]
  let mut command = Command::new("open");
  #[cfg(target_os = "windows")]
  let mut command = {
    use std::os::windows::process::CommandExt;
    let mut c = Command::new("cmd");
    c.args(["/C", "start", ""]).creation_flags(0x0800_0000);   // CREATE_NO_WINDOW: no console flashes up
    c
  };
  #[cfg(all(unix, not(target_os = "macos")))]
  let mut command = Command::new("xdg-open");
  command.arg(&url).spawn().map(|_| ()).map_err(|e| format!("Could not open the web browser: {e}"))
}

#[cfg(test)]
mod tests {
  use super::check;

  #[test]
  fn open_url_takes_plain_https_links_only() {
    assert!(check("https://ollama.com").is_ok());
    assert!(check("https://lmstudio.ai/models/qwen4").is_ok());
    for bad in ["http://x", "https://", "https://a b", "https://a\"b", "file:///etc/passwd", "https://a&calc", "https://a|b", "https://a%PATH%b"] {
      assert!(check(bad).is_err(), "{bad}");
    }
  }
}
