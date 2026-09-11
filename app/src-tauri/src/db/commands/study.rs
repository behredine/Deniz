use super::*;
use rusqlite::Connection;

fn conn(state: &State<crate::AppState>) -> std::sync::MutexGuard<'_, Connection> {
    state.db.conn.lock().unwrap()
}

#[tauri::command]
pub fn record_learning_evidence(
    state: State<crate::AppState>,
    document_id: Option<String>,
    concept_id: Option<String>,
    kind: String,
    value: Option<f64>,
    detail: Option<String>,
) -> Result<(), String> {
    let c = conn(&state);
    c.execute(
        "INSERT INTO learning_evidence (id, document_id, concept_id, kind, value, detail, created_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7)",
        params![helpers::new_id(), document_id, concept_id, kind, value, detail, helpers::now()],
    )
    .map_err(|e| e.to_string())?;

    // Update learner concept state when relevant.
    if let Some(cid) = concept_id {
        match kind.as_str() {
            "quiz_answer" => {
                let correct = value.unwrap_or(0.0) >= 0.5;
                let (qc, qt, tm, asked): (i64, i64, i64, i64) = c
                    .query_row(
                        "SELECT quiz_correct, quiz_total, times_missed, times_asked
                         FROM learner_concept_state WHERE concept_id = ?1",
                        [&cid],
                        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
                    )
                    .optional()
                    .map_err(|e| e.to_string())?
                    .unwrap_or((0, 0, 0, 0));
                let new_qt = qt + 1;
                let new_qc = if correct { qc + 1 } else { qc };
                let new_tm = if !correct { tm + 1 } else { tm };
                let conf = if new_qt == 0 { 0.0 } else { new_qc as f64 / new_qt as f64 };
                c.execute(
                    "INSERT INTO learner_concept_state (concept_id, confidence, quiz_correct, quiz_total, times_missed, times_asked)
                     VALUES (?1,?2,?3,?4,?5,0)
                     ON CONFLICT(concept_id) DO UPDATE SET
                       confidence = excluded.confidence,
                       quiz_correct = excluded.quiz_correct,
                       quiz_total = excluded.quiz_total,
                       times_missed = excluded.times_missed",
                    params![cid, conf, new_qc, new_qt, new_tm],
                )
                .map_err(|e| e.to_string())?;
            }
            "asked" => {
                c.execute(
                    "INSERT INTO learner_concept_state (concept_id, confidence, times_asked)
                     VALUES (?1, 0.5, 1)
                     ON CONFLICT(concept_id) DO UPDATE SET times_asked = times_asked + 1",
                    [cid],
                )
                .map_err(|e| e.to_string())?;
            }
            "explained" => {
                c.execute(
                    "INSERT INTO learner_concept_state (concept_id, confidence, explanations)
                     VALUES (?1, 0.5, 1)
                     ON CONFLICT(concept_id) DO UPDATE SET explanations = explanations + 1",
                    [cid],
                )
                .map_err(|e| e.to_string())?;
            }
            _ => {}
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_study_sessions(
    state: State<crate::AppState>,
    document_id: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    let c = conn(&state);
    let limit = limit.unwrap_or(50);
    let mut sql = String::from(
        "SELECT id, document_id, started_at, ended_at, duration_s, pages_visited,
                questions_asked, quizzes_done, comprehension_checks, audio_used, score_avg
         FROM study_sessions",
    );
    if document_id.is_some() {
        sql.push_str(" WHERE document_id = ?1");
    }
    sql.push_str(" ORDER BY started_at DESC LIMIT ");
    sql.push_str(&limit.to_string());

    let mut q = c.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = match &document_id {
        Some(id) => q
            .query_map([id], |r| {
                Ok(serde_json::json!({
                    "id": r.get::<_, String>(0)?,
                    "document_id": r.get::<_, Option<String>>(1)?,
                    "started_at": r.get::<_, String>(2)?,
                    "ended_at": r.get::<_, Option<String>>(3)?,
                    "duration_s": r.get::<_, i64>(4)?,
                    "pages_visited": r.get::<_, i64>(5)?,
                    "questions_asked": r.get::<_, i64>(6)?,
                    "quizzes_done": r.get::<_, i64>(7)?,
                    "comprehension_checks": r.get::<_, i64>(8)?,
                    "audio_used": r.get::<_, i64>(9)?,
                    "score_avg": r.get::<_, Option<f64>>(10)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?,
        None => q
            .query_map([], |r| {
                use rusqlite::Row;
                Ok(serde_json::json!({
                    "id": r.get::<_, String>(0)?,
                    "document_id": r.get::<_, Option<String>>(1)?,
                    "started_at": r.get::<_, String>(2)?,
                    "ended_at": r.get::<_, Option<String>>(3)?,
                    "duration_s": r.get::<_, i64>(4)?,
                    "pages_visited": r.get::<_, i64>(5)?,
                    "questions_asked": r.get::<_, i64>(6)?,
                    "quizzes_done": r.get::<_, i64>(7)?,
                    "comprehension_checks": r.get::<_, i64>(8)?,
                    "audio_used": r.get::<_, i64>(9)?,
                    "score_avg": r.get::<_, Option<f64>>(10)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?,
    };
    Ok(rows)
}

#[tauri::command]
pub fn get_weak_concepts(
    state: State<crate::AppState>,
    document_id: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<serde_json::Value>, String> {
    let c = conn(&state);
    let limit = limit.unwrap_or(20);
    let mut sql = String::from(
        "SELECT c.name, l.confidence, l.times_asked, l.quiz_correct, l.quiz_total,
                l.explanations, l.times_missed, c.id
         FROM learner_concept_state l
         JOIN concepts c ON c.id = l.concept_id",
    );
    if document_id.is_some() {
        sql.push_str(" WHERE c.document_id = ?1");
    }
    sql.push_str(" ORDER BY l.confidence ASC LIMIT ");
    sql.push_str(&limit.to_string());

    let mut q = c.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = match &document_id {
        Some(id) => q
            .query_map([id], |r| {
                use rusqlite::Row;
                Ok(serde_json::json!({
                    "name": r.get::<_, String>(0)?,
                    "confidence": r.get::<_, f64>(1)?,
                    "times_asked": r.get::<_, i64>(2)?,
                    "quiz_correct": r.get::<_, i64>(3)?,
                    "quiz_total": r.get::<_, i64>(4)?,
                    "explanations": r.get::<_, i64>(5)?,
                    "times_missed": r.get::<_, i64>(6)?,
                    "concept_id": r.get::<_, String>(7)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?,
        None => q
            .query_map([], |r| {
                use rusqlite::Row;
                Ok(serde_json::json!({
                    "name": r.get::<_, String>(0)?,
                    "confidence": r.get::<_, f64>(1)?,
                    "times_asked": r.get::<_, i64>(2)?,
                    "quiz_correct": r.get::<_, i64>(3)?,
                    "quiz_total": r.get::<_, i64>(4)?,
                    "explanations": r.get::<_, i64>(5)?,
                    "times_missed": r.get::<_, i64>(6)?,
                    "concept_id": r.get::<_, String>(7)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?,
    };
    Ok(rows)
}

#[tauri::command]
pub fn get_progress(
    state: State<crate::AppState>,
    document_id: String,
) -> Result<serde_json::Value, String> {
    let c = conn(&state);
    let today = helpers::now();

    let total_time: i64 = c
        .query_row(
            "SELECT COALESCE(SUM(duration_s),0) FROM study_sessions WHERE document_id = ?1",
            [&document_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    let today_time: i64 = c
        .query_row(
            "SELECT COALESCE(SUM(duration_s),0) FROM study_sessions
             WHERE document_id = ?1 AND substr(started_at,1,10) = substr(?2,1,10)",
            params![document_id, today],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    let questions: i64 = c
        .query_row(
            "SELECT COUNT(*) FROM questions WHERE document_id = ?1",
            [&document_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    let quiz_avg: Option<f64> = c
        .query_row(
            "SELECT AVG(score) FROM quiz_attempts WHERE document_id = ?1",
            [&document_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let pages_visited: i64 = c
        .query_row(
            "SELECT COUNT(DISTINCT page_number) FROM page_visits WHERE document_id = ?1",
            [&document_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "document_id": document_id,
        "total_time_s": total_time,
        "today_time_s": today_time,
        "questions_asked": questions,
        "quiz_avg": quiz_avg,
        "pages_visited": pages_visited,
    }))
}