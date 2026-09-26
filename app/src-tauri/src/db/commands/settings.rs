use super::*;
use rusqlite::{params, Connection, OptionalExtension};

fn conn<'a>(state: &'a State<'a, crate::AppState>) -> std::sync::MutexGuard<'a, Connection> {
    state.db.conn.lock().unwrap()
}

#[tauri::command]
pub fn get_setting(state: State<crate::AppState>, key: String) -> Result<Option<String>, String> {
    let c = conn(&state);
    let v = c
        .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0))
        .optional()
        .map_err(|e| e.to_string())?;
    Ok(v)
}

#[tauri::command]
pub fn get_settings(state: State<crate::AppState>) -> Result<serde_json::Value, String> {
    let c = conn(&state);
    let mut q = c
        .prepare("SELECT key, value FROM settings")
        .map_err(|e| e.to_string())?;
    let rows = q
        .query_map([], |r| {
            let k: String = r.get(0)?;
            let v: String = r.get(1)?;
            Ok((k, v))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let mut map = serde_json::Map::new();
    for (k, v) in rows {
        map.insert(k, serde_json::Value::String(v));
    }
    Ok(serde_json::Value::Object(map))
}

#[tauri::command]
pub fn set_setting(state: State<crate::AppState>, key: String, value: String) -> Result<(), String> {
    let c = conn(&state);
    c.execute(
        "INSERT INTO settings (key, value, updated_at) VALUES (?1,?2,?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, helpers::now()],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}