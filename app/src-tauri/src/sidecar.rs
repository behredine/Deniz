use std::net::TcpStream;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime};

pub struct SidecarState {
    child: Mutex<Option<Child>>,
}

impl SidecarState {
    pub fn new() -> Self {
        Self { child: Mutex::new(None) }
    }
}

pub fn is_port_listening(port: u16) -> bool {
    TcpStream::connect_timeout(
        &std::net::SocketAddr::from(([127, 0, 0, 1], port)),
        Duration::from_millis(300),
    ).is_ok()
}

pub fn resolve_omniroute_command<R: Runtime>(app: &AppHandle<R>) -> Command {
    let executable = if cfg!(target_os = "windows") { "omniroute.cmd" } else { "omniroute" };
    let mut candidates = Vec::new();

    if let Ok(resource_dir) = app.path().resource_dir() {
        if cfg!(target_os = "windows") {
            candidates.push(resource_dir.join("binaries").join("omniroute.exe"));
            candidates.push(resource_dir.join("binaries").join("omniroute.cmd"));
            candidates.push(resource_dir.join("omniroute.exe"));
            candidates.push(resource_dir.join("omniroute.cmd"));
        } else {
            candidates.push(resource_dir.join("binaries").join("omniroute"));
            candidates.push(resource_dir.join("omniroute"));
        }
    }

    if cfg!(target_os = "windows") {
        if let Some(app_data) = std::env::var_os("APPDATA") {
            candidates.push(std::path::PathBuf::from(app_data).join("npm").join("omniroute.cmd"));
        }
        if let Some(user_profile) = std::env::var_os("USERPROFILE") {
            candidates.push(std::path::PathBuf::from(user_profile).join("AppData\\Roaming\\npm\\omniroute.cmd"));
        }
    } else if let Some(home) = std::env::var_os("HOME") {
        let home_path = std::path::PathBuf::from(home);
        candidates.push(home_path.join(".npm-global/bin/omniroute"));
        candidates.push(home_path.join(".nvm/versions/node/current/bin/omniroute"));
    }

    let found_path = candidates.into_iter().find(|candidate| candidate.exists());

    match found_path {
        Some(path) if cfg!(target_os = "windows") && path.extension().and_then(|v| v.to_str()) == Some("cmd") => {
            let mut cmd = Command::new("cmd");
            cmd.arg("/C").arg(path);
            cmd
        }
        Some(path) => Command::new(path),
        None => {
            if cfg!(target_os = "windows") {
                let mut cmd = Command::new("cmd");
                cmd.arg("/C").arg(executable);
                cmd
            } else {
                Command::new(executable)
            }
        }
    }
}

pub fn start<R: Runtime>(app: &AppHandle<R>) {
    if is_port_listening(20128) {
        return;
    }

    let mut command = resolve_omniroute_command(app);
    command.args(["serve", "--port", "20128", "--no-open"]);

    command
        .env("OMNIROUTE_HOST", "127.0.0.1")
        .env("OMNIROUTE_SERVER_HOST", "127.0.0.1")
        .env("OMNIROUTE_PORT", "20128")
        .env("PORT", "20128")
        .env("REQUIRE_API_KEY", "false")
        .env("STORAGE_ENCRYPTION_KEY", "a8b4f1596e83db606b2211c1719b9c5072f4f13d573791e5f4f3897dd24db25d")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    if let Ok(process) = command.spawn() {
        if let Ok(mut slot) = app.state::<SidecarState>().child.lock() {
            *slot = Some(process);
        }
    }
}

pub fn stop<R: Runtime>(app: &AppHandle<R>) {
    if let Ok(mut slot) = app.state::<SidecarState>().child.lock() {
        if let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[tauri::command]
pub async fn register_omniroute_key<R: Runtime>(
    app: AppHandle<R>,
    provider: String,
    api_key: String,
) -> Result<bool, String> {
    let omni_provider = match provider.as_str() {
        "google" => "gemini",
        other => other,
    };

    let mut command = resolve_omniroute_command(&app);
    command.args(["providers", "add", omni_provider, "--credential", &api_key]);

    command
        .env("OMNIROUTE_HOST", "127.0.0.1")
        .env("OMNIROUTE_SERVER_HOST", "127.0.0.1")
        .env("OMNIROUTE_PORT", "20128")
        .env("STORAGE_ENCRYPTION_KEY", "a8b4f1596e83db606b2211c1719b9c5072f4f13d573791e5f4f3897dd24db25d");

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let output = command.output().map_err(|e| e.to_string())?;
    Ok(output.status.success())
}

#[tauri::command]
pub fn check_omniroute_status() -> bool {
    is_port_listening(20128)
}
