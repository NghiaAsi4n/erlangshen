use sha2::{Digest, Sha256};
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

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

/// Runs a dialog script without a console window. Without UTF-8 output, Vietnamese file names arrive garbled.
#[cfg(target_os = "windows")]
fn run_dialog(script: &str) -> Result<Option<String>, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let script = format!("[Console]::OutputEncoding = [Text.Encoding]::UTF8\n{script}");
    let out = Command::new("powershell")
        .args(["-NoProfile", "-STA", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
    Ok(if path.is_empty() { None } else { Some(path) })
}

#[cfg(not(target_os = "windows"))]
fn run_dialog(mut dialog: Command) -> Result<Option<String>, String> {
    let out = dialog.output().map_err(|e| e.to_string())?;
    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
    Ok(if !out.status.success() || path.is_empty() { None } else { Some(path) })
}

/// `extensions` are fixed in this file, never user input.
fn pick_file(title: &str, extensions: &[&str]) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        let filter = extensions.iter().map(|e| format!("*.{e}")).collect::<Vec<_>>().join(";");
        run_dialog(&format!(
            r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = '{title}'
$d.Filter = '{title} ({filter})|{filter}|All Files (*.*)|*.*'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.FileName }}
"#
        ))
    }
    #[cfg(target_os = "macos")]
    {
        let types = extensions.iter().map(|e| format!("\"{e}\"")).collect::<Vec<_>>().join(", ");
        let mut dialog = Command::new("osascript");
        dialog.args(["-e", &format!("POSIX path of (choose file with prompt \"{title}\" of type {{{types}}})")]);
        run_dialog(dialog)
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let filter = extensions.iter().map(|e| format!("*.{e}")).collect::<Vec<_>>().join(" ");
        let mut dialog = Command::new("zenity");
        dialog.args(["--file-selection", &format!("--title={title}"), &format!("--file-filter={filter}")]);
        run_dialog(dialog)
    }
}

// Async, so an open dialog does not freeze the window
#[tauri::command(async)]
fn pick_video_file() -> Result<Option<String>, String> {
    pick_file("Select Source Video", &["mp4", "mov", "mkv", "avi", "webm"])
}

#[tauri::command(async)]
fn pick_subtitle_file() -> Result<Option<String>, String> {
    pick_file("Select Subtitles", &["srt", "vtt"])
}

#[tauri::command(async)]
fn pick_save_path(default_name: String) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        // PowerShell also accepts typographic quotes as string delimiters, so allowlist instead
        let safe_name: String = default_name
            .chars()
            .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '.' | '_' | '-' | '(' | ')'))
            .collect();
        let script = format!(
            r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Title = 'Export MP4 Output'
$d.FileName = '{}'
$d.Filter = 'MP4 Video (*.mp4)|*.mp4'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.FileName }}
"#,
            safe_name
        );
        run_dialog(&script)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = default_name;
        Err("Type the output path instead; this system has no save dialog yet".to_string())
    }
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
