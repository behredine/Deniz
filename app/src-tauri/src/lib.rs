pub mod db;
pub mod helpers;
pub mod sidecar;

use db::Db;

use tauri::Manager;

pub struct AppState {
    pub db: Db,
}

#[tauri::command]
fn ping() -> String {
    "pong".to_string()
}

pub fn run() {
    tauri::Builder::default()
        // Must stay first: a second launch has to be intercepted before the
        // other plugins start work, otherwise two processes end up contending
        // for the same SQLite file and the second window can come up blank.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            let target = app
                .get_webview_window("main")
                .or_else(|| app.webview_windows().into_values().next());
            if let Some(window) = target {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));
            let db = Db::open(&app_dir)?;
            app.manage(AppState { db });
            app.manage(sidecar::SidecarState::new());
            sidecar::start(&app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ping,
            db::commands::documents::import_document,
            db::commands::documents::list_documents,
            db::commands::documents::get_document,
            db::commands::documents::delete_document,
            db::commands::documents::get_pages,
            db::commands::documents::get_sections,
            db::commands::documents::get_chunks,
            db::commands::documents::save_page_visit,
            db::commands::documents::scan_local_pdfs,
            db::commands::documents::read_local_file_bytes,
            db::commands::settings::get_setting,
            db::commands::settings::set_setting,
            db::commands::settings::get_settings,
            db::commands::study::get_study_sessions,
            db::commands::study::get_progress,
            db::commands::study::get_weak_concepts,
            db::commands::study::record_learning_evidence,
            sidecar::register_omniroute_key,
            sidecar::check_omniroute_status,
        ])
        .build(tauri::generate_context!())
        .expect("error while building application")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit) {
                sidecar::stop(app);
            }
        });
}

// Re-export shared helper types for command modules.
pub use helpers::*;
