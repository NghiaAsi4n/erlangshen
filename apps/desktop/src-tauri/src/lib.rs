use sha2::{Digest, Sha256};
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::WebviewWindow;

fn app_data_dir() -> PathBuf {
    let base = env::var("APPDATA")
        .or_else(|_| env::var("HOME"))
        .unwrap_or_else(|_| ".".to_string());
    PathBuf::from(base).join("ErlangShen")
}

fn projects_dir() -> PathBuf {
    app_data_dir().join("projects")
}

/// Secret the local engine writes on startup; required on every engine call except /health.
#[tauri::command]
fn get_engine_token() -> Result<String, String> {
    if let Ok(token) = env::var("ERLANGSHEN_ENGINE_TOKEN") {
        if !token.trim().is_empty() {
            return Ok(token.trim().to_string());
        }
    }
    fs::read_to_string(app_data_dir().join("engine-token"))
        .map(|t| t.trim().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_machine_hwid() -> String {
    let host = env::var("COMPUTERNAME")
        .or_else(|_| env::var("HOSTNAME"))
        .unwrap_or_else(|_| "unknown-host".to_string());
    let user = env::var("USERNAME")
        .or_else(|_| env::var("USER"))
        .unwrap_or_else(|_| "unknown-user".to_string());
    let seed = format!(
        "erlangshen:{}:{}:{}:{}",
        env::consts::OS,
        env::consts::ARCH,
        host,
        user
    );
    let mut hasher = Sha256::new();
    hasher.update(seed.as_bytes());
    let digest = hasher.finalize();
    format!("es-{:x}", digest)[..27].to_string()
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Only http/https URLs are allowed".to_string());
    }
    // No shell involved: cmd.exe would interpret `&` and friends inside the URL
    #[cfg(target_os = "windows")]
    let status = Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", &url])
        .status();
    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(&url).status();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = Command::new("xdg-open").arg(&url).status();

    status.map(|_| ()).map_err(|e| e.to_string())
}

/// Shows the folder with this app's projects in the file manager.
#[tauri::command]
fn open_data_folder() -> Result<(), String> {
    let dir = app_data_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    // Not waited for: explorer reports failure even when it opened the folder
    Command::new(program).arg(dir).spawn().map(|_| ()).map_err(|e| e.to_string())
}

static DIALOG_OPEN: AtomicBool = AtomicBool::new(false);

/// Held while a file dialog is open, so a second click cannot stack another one on top of it.
struct DialogTurn;

impl DialogTurn {
    fn take() -> Option<Self> {
        (!DIALOG_OPEN.swap(true, Ordering::SeqCst)).then_some(Self)
    }
}

impl Drop for DialogTurn {
    fn drop(&mut self) {
        DIALOG_OPEN.store(false, Ordering::SeqCst);
    }
}

fn path_text(file: rfd::FileHandle) -> String {
    file.path().to_string_lossy().into_owned()
}

/// The dialog belongs to the app window: it stays in front of it and blocks it until it closes.
async fn pick_file(window: WebviewWindow, title: &str, kind: &str, extensions: &[&str]) -> Option<String> {
    let _turn = DialogTurn::take()?;
    let dialog = rfd::AsyncFileDialog::new().set_parent(&window).set_title(title).add_filter(kind, extensions);
    dialog.pick_file().await.map(path_text)
}

#[tauri::command]
async fn pick_video_file(window: WebviewWindow, title: String) -> Option<String> {
    pick_file(window, &title, "Video", &["mp4", "mov", "mkv", "avi", "webm"]).await
}

#[tauri::command]
async fn pick_subtitle_file(window: WebviewWindow, title: String) -> Option<String> {
    pick_file(window, &title, "SRT, VTT", &["srt", "vtt"]).await
}

#[tauri::command]
async fn pick_save_path(window: WebviewWindow, title: String, default_name: String) -> Option<String> {
    let _turn = DialogTurn::take()?;
    let dialog = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title(title)
        .set_file_name(default_name)
        .add_filter("MP4", &["mp4"]);
    dialog.save_file().await.map(path_text)
}

#[tauri::command]
fn save_local_project(id: String, payload_json: String) -> Result<String, String> {
    let safe_id: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if safe_id.is_empty() {
        return Err("Invalid project id".to_string());
    }
    let dir = projects_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("{}.esproj", safe_id));
    fs::write(&file, payload_json).map_err(|e| e.to_string())?;
    Ok(file.to_string_lossy().to_string())
}

#[tauri::command]
fn delete_local_project(id: String) -> Result<bool, String> {
    let safe_id: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if safe_id.is_empty() {
        return Err("Invalid project id".to_string());
    }
    let dir = projects_dir();
    let esproj = dir.join(format!("{}.esproj", safe_id));
    let legacy = dir.join(format!("{}.json", safe_id));
    let mut deleted = false;
    if esproj.exists() {
        fs::remove_file(&esproj).map_err(|e| e.to_string())?;
        deleted = true;
    }
    if legacy.exists() {
        fs::remove_file(&legacy).map_err(|e| e.to_string())?;
        deleted = true;
    }
    Ok(deleted)
}

#[tauri::command]
fn list_local_projects() -> Result<Vec<String>, String> {
    let dir = projects_dir();
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut out = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let p = entry.path();
        let ext = p.extension().and_then(|e| e.to_str());
        if ext == Some("esproj") || ext == Some("json") {
            if let Ok(content) = fs::read_to_string(&p) {
                out.push(content);
            }
        }
    }
    Ok(out)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_machine_hwid,
            get_engine_token,
            open_external_url,
            open_data_folder,
            pick_video_file,
            pick_subtitle_file,
            pick_save_path,
            save_local_project,
            delete_local_project,
            list_local_projects
        ])
        .run(tauri::generate_context!())
        .expect("error while running Erlang Shen Desktop");
}

#[cfg(test)]
mod tests {
    use super::DialogTurn;

    #[test]
    fn only_one_file_dialog_opens_at_a_time() {
        let first = DialogTurn::take();
        assert!(first.is_some());
        assert!(DialogTurn::take().is_none());
        drop(first);
        assert!(DialogTurn::take().is_some());
    }
}
