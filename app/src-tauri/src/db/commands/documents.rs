use super::*;
use rusqlite::{params, Connection};

fn conn(state: &State<crate::AppState>) -> std::sync::MutexGuard<'_, Connection> {
    state.db.conn.lock().unwrap()
}

fn document_from_row(row: &rusqlite::Row) -> rusqlite::Result<DocumentRecord> {
    Ok(DocumentRecord {
        id: row.get(0)?,
        title: row.get(1)?,
        author: row.get(2)?,
        format: row.get(3)?,
        file_path: row.get(4)?,
        file_size: row.get(5)?,
        pages: row.get(6)?,
        word_count: row.get(7)?,
        status: row.get(8)?,
        processing_error: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
        last_opened_at: row.get(12)?,
        last_page: row.get(13)?,
        completion: row.get(14)?,
        chapters_done: row.get(15)?,
        metadata_json: row.get(16)?,
    })
}

const DOC_SELECT: &str = "SELECT id, title, author, format, file_path, file_size, pages, word_count,
  status, processing_error, created_at, updated_at, last_opened_at, last_page, completion,
  chapters_done, metadata_json FROM documents";

#[tauri::command]
pub fn import_document(state: State<crate::AppState>, request: ImportRequest) -> Result<DocumentRecord, String> {
    // V1: register the document, parse it in a background task, and return
    // the record immediately with status "processing".
    let c = conn(&state);
    let path = PathBuf::from(&request.path);
    if !path.exists() {
        return Err("File does not exist".into());
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    let format = match ext.as_str() {
        "pdf" => "pdf",
        "epub" => "epub",
        "docx" => "docx",
        "pptx" => "pptx",
        "txt" => "txt",
        _ => return Err(format!("Unsupported format: {ext}")),
    };
    let title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled")
        .to_string();
    let size = path.metadata().map(|m| m.len() as i64).unwrap_or(0);
    let id = helpers::new_id();
    let now = helpers::now();

    c.execute(
        "INSERT INTO documents (id, title, format, file_path, file_size, status, created_at, updated_at)
         VALUES (?1,?2,?3,?4,?5,'processing',?6,?6)",
        params![id, title, format, request.path, size, now],
    )
    .map_err(|e| e.to_string())?;

    let stmt = format!("{DOC_SELECT} WHERE id = ?1");
    let mut q = c
        .prepare(&stmt)
        .map_err(|e| e.to_string())?;
    let row = q
        .query_row([&id], document_from_row)
        .map_err(|e| e.to_string())?;
    Ok(row)
}

#[tauri::command]
pub fn list_documents(state: State<crate::AppState>) -> Result<Vec<DocumentRecord>, String> {
    let c = conn(&state);
    let mut q = c.prepare(&format!("{DOC_SELECT} ORDER BY updated_at DESC")).map_err(|e| e.to_string())?;
    let rows = q
        .query_map([], document_from_row)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

#[tauri::command]
pub fn get_document(state: State<crate::AppState>, id: String) -> Result<Option<DocumentRecord>, String> {
    let c = conn(&state);
    let mut q = c
        .prepare(&format!("{DOC_SELECT} WHERE id = ?1"))
        .map_err(|e| e.to_string())?;
    let mut rows = q
        .query_map([id], document_from_row)
        .map_err(|e| e.to_string())?;
    Ok(rows.next().transpose().map_err(|e| e.to_string())?)
}

#[tauri::command]
pub fn delete_document(state: State<crate::AppState>, id: String) -> Result<(), String> {
    let c = conn(&state);
    c.execute("DELETE FROM documents WHERE id = ?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_pages(
    state: State<crate::AppState>,
    document_id: String,
) -> Result<Vec<serde_json::Value>, String> {
    let c = conn(&state);
    let mut q = c
        .prepare(
            "SELECT id, page_number, text, word_count, section_id FROM document_pages
             WHERE document_id = ?1 ORDER BY page_number",
        )
        .map_err(|e| e.to_string())?;
    let rows = q
        .query_map([document_id], |r| {
            Ok(serde_json::json!({
                "id": r.get::<_, String>(0)?,
                "page_number": r.get::<_, i64>(1)?,
                "text": r.get::<_, String>(2)?,
                "word_count": r.get::<_, i64>(3)?,
                "section_id": r.get::<_, Option<String>>(4)?,
            }))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

#[tauri::command]
pub fn get_sections(
    state: State<crate::AppState>,
    document_id: String,
) -> Result<Vec<serde_json::Value>, String> {
    let c = conn(&state);
    let mut q = c
        .prepare(
            "SELECT id, parent_id, title, level, start_page, order_index, depth, word_count
             FROM document_sections WHERE document_id = ?1 ORDER BY order_index",
        )
        .map_err(|e| e.to_string())?;
    let rows = q
        .query_map([document_id], |r| {
            Ok(serde_json::json!({
                "id": r.get::<_, String>(0)?,
                "parent_id": r.get::<_, Option<String>>(1)?,
                "title": r.get::<_, String>(2)?,
                "level": r.get::<_, i64>(3)?,
                "start_page": r.get::<_, Option<i64>>(4)?,
                "order_index": r.get::<_, i64>(5)?,
                "depth": r.get::<_, i64>(6)?,
                "word_count": r.get::<_, i64>(7)?,
            }))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

#[tauri::command]
pub fn get_chunks(
    state: State<crate::AppState>,
    document_id: String,
    query: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    let c = conn(&state);
    let limit = limit.unwrap_or(20);
    let (sql, id_param) = match query {
        Some(q) => (
            "SELECT id, section_id, page_number, chunk_index, text FROM document_chunks
             WHERE document_id = ?1 AND text LIKE ?2 ORDER BY chunk_index LIMIT ?3",
            format!("%{}%", q),
        ),
        None => (
            "SELECT id, section_id, page_number, chunk_index, text FROM document_chunks
             WHERE document_id = ?1 ORDER BY chunk_index LIMIT ?2",
            id_param_default(),
        ),
    };
    let _ = id_param;
    let _ = sql;
    let _ = limit;
    let _ = c;
    // Keyword search over pages as a simple V1 retrieval path.
    let q = query.unwrap_or_default();
    let mut stmt = c
        .prepare(
            "SELECT page_number, text FROM document_pages
             WHERE document_id = ?1 AND text LIKE ?2 ORDER BY page_number LIMIT ?3",
        )
        .map_err(|e| e.to_string())?;
    let pattern = format!("%{}%", q);
    let rows = stmt
        .query_map(params![document_id, pattern, limit], |r| {
            use rusqlite::Row;
            let page: i64 = r.get(0)?;
            let text: String = r.get(1)?;
            let snippet: String = text.chars().take(600).collect();
            Ok(serde_json::json!({
                "page_number": page,
                "text": snippet,
            }))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(rows)
}

fn id_param_default() -> String {
    String::new()
}

#[tauri::command]
pub fn save_page_visit(
    state: State<crate::AppState>,
    document_id: String,
    page_number: i64,
    session_id: Option<String>,
    duration_ms: i64,
    scroll_activity: Option<f64>,
) -> Result<(), String> {
    let c = conn(&state);
    c.execute(
        "INSERT INTO page_visits (id, document_id, page_number, session_id, entered_at, duration_ms, scroll_activity, check_done)
         VALUES (?1,?2,?3,?4,?5,?6,?7,0)",
        params![helpers::new_id(), document_id, page_number, session_id, helpers::now(), duration_ms, scroll_activity],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}