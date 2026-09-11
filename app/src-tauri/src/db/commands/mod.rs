pub mod documents;
pub mod settings;
pub mod study;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::State;

use crate::db::Db;
use crate::helpers;

pub struct ImportRequest {
    pub path: String,
    pub copy_into_library: Option<bool>,
}

pub struct DocumentRecord {
    pub id: String,
    pub title: String,
    pub author: Option<String>,
    pub format: String,
    pub file_path: String,
    pub file_size: i64,
    pub pages: i64,
    pub word_count: i64,
    pub status: String,
    pub processing_error: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub last_opened_at: Option<String>,
    pub last_page: i64,
    pub completion: f64,
    pub chapters_done: i64,
    pub metadata_json: Option<String>,
}

fn db(state: &State<crate::AppState>) -> &Mutex<rusqlite::Connection> {
    &state.db.conn
}