// Frontend SQLite via sql.js (WASM). Mirror of the Rust schema in
// src-tauri/src/db/schema.rs. Works in browser mode; when running under
// Tauri the native Rust commands can be used instead.

import initSqlJs from 'sql.js'
import type { Database as SqlJsDb } from 'sql.js'
import localforage from 'localforage'

let dbPromise: Promise<{ db: SqlJsDb }> | null = null

const forage = localforage.createInstance({
  name: 'deniz',
  storeName: 'db',
})

const SCHEMA = `
CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  author        TEXT,
  format        TEXT NOT NULL,
  file_path     TEXT NOT NULL,
  file_size     INTEGER NOT NULL DEFAULT 0,
  pages         INTEGER NOT NULL DEFAULT 0,
  word_count    INTEGER NOT NULL DEFAULT 0,
  language      TEXT,
  cover         TEXT,
  status        TEXT NOT NULL DEFAULT 'indexed',
  processing_error TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  last_opened_at TEXT,
  last_page     INTEGER NOT NULL DEFAULT 0,
  completion    REAL NOT NULL DEFAULT 0,
  chapters_done INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_documents_updated ON documents (updated_at DESC);
CREATE TABLE IF NOT EXISTS document_sections (
  id           TEXT PRIMARY KEY,
  document_id  TEXT NOT NULL,
  parent_id    TEXT,
  title        TEXT NOT NULL,
  level        INTEGER NOT NULL DEFAULT 0,
  start_page   INTEGER,
  end_page     INTEGER,
  start_offset INTEGER NOT NULL DEFAULT 0,
  end_offset   INTEGER NOT NULL DEFAULT 0,
  depth        INTEGER NOT NULL DEFAULT 0,
  order_index  INTEGER NOT NULL DEFAULT 0,
  word_count   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sections_doc ON document_sections (document_id, order_index);
CREATE TABLE IF NOT EXISTS document_pages (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  text        TEXT NOT NULL DEFAULT '',
  char_count  INTEGER NOT NULL DEFAULT 0,
  word_count  INTEGER NOT NULL DEFAULT 0,
  section_id  TEXT
);
CREATE INDEX IF NOT EXISTS idx_pages_doc ON document_pages (document_id, page_number);
CREATE TABLE IF NOT EXISTS document_chunks (
  id           TEXT PRIMARY KEY,
  document_id  TEXT NOT NULL,
  section_id   TEXT,
  page_number  INTEGER,
  chunk_index  INTEGER NOT NULL DEFAULT 0,
  text         TEXT NOT NULL,
  char_count   INTEGER NOT NULL DEFAULT 0,
  keywords     TEXT
);
CREATE INDEX IF NOT EXISTS idx_chunks_doc ON document_chunks (document_id, chunk_index);
CREATE TABLE IF NOT EXISTS concepts (
  id            TEXT PRIMARY KEY,
  document_id   TEXT NOT NULL,
  section_id    TEXT,
  parent_id     TEXT,
  name          TEXT NOT NULL,
  definition    TEXT,
  level         INTEGER NOT NULL DEFAULT 0,
  importance    REAL NOT NULL DEFAULT 0.5,
  page_number   INTEGER,
  order_index   INTEGER NOT NULL DEFAULT 0,
  depth         INTEGER NOT NULL DEFAULT 0,
  cache_state   TEXT NOT NULL DEFAULT 'generated'
);
CREATE INDEX IF NOT EXISTS idx_concepts_doc ON concepts (document_id, depth, order_index);
CREATE TABLE IF NOT EXISTS concept_relations (
  id          TEXT PRIMARY KEY,
  source_id   TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  relation    TEXT NOT NULL,
  strength    REAL NOT NULL DEFAULT 1.0
);
CREATE TABLE IF NOT EXISTS questions (
  id          TEXT PRIMARY KEY,
  document_id TEXT,
  section_id  TEXT,
  page_number INTEGER,
  user_text   TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  has_answer  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS conversations (
  id          TEXT PRIMARY KEY,
  document_id TEXT,
  title       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  role            TEXT NOT NULL,
  content         TEXT NOT NULL,
  context_json    TEXT,
  tokens_in       INTEGER NOT NULL DEFAULT 0,
  tokens_out      INTEGER NOT NULL DEFAULT 0,
  model           TEXT,
  provider        TEXT,
  created_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quizzes (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  section_id  TEXT,
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL,
  difficulty  TEXT NOT NULL DEFAULT 'auto',
  source_json TEXT,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quiz_questions (
  id           TEXT PRIMARY KEY,
  quiz_id      TEXT NOT NULL,
  concept_id   TEXT,
  question     TEXT NOT NULL,
  options      TEXT NOT NULL,
  correct_idx  INTEGER NOT NULL,
  explanation  TEXT,
  order_index  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id            TEXT PRIMARY KEY,
  quiz_id       TEXT NOT NULL,
  document_id   TEXT,
  session_id    TEXT,
  score         REAL NOT NULL DEFAULT 0,
  total         INTEGER NOT NULL DEFAULT 0,
  correct       INTEGER NOT NULL DEFAULT 0,
  answers_json  TEXT,
  completed_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS learning_evidence (
  id          TEXT PRIMARY KEY,
  document_id TEXT,
  concept_id  TEXT,
  quiz_id     TEXT,
  question_id TEXT,
  kind        TEXT NOT NULL,
  value       REAL,
  detail      TEXT,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS learner_concept_state (
  concept_id       TEXT PRIMARY KEY,
  confidence       REAL NOT NULL DEFAULT 0.5,
  times_asked      INTEGER NOT NULL DEFAULT 0,
  quiz_correct     INTEGER NOT NULL DEFAULT 0,
  quiz_total       INTEGER NOT NULL DEFAULT 0,
  explanations     INTEGER NOT NULL DEFAULT 0,
  times_missed     INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT,
  next_review_at   TEXT
);
CREATE TABLE IF NOT EXISTS study_sessions (
  id          TEXT PRIMARY KEY,
  document_id TEXT,
  section_id  TEXT,
  started_at  TEXT NOT NULL,
  ended_at    TEXT,
  duration_s  INTEGER NOT NULL DEFAULT 0,
  pages_visited INTEGER NOT NULL DEFAULT 0,
  page_min    INTEGER,
  page_max    INTEGER,
  questions_asked INTEGER NOT NULL DEFAULT 0,
  quizzes_done INTEGER NOT NULL DEFAULT 0,
  comprehension_checks INTEGER NOT NULL DEFAULT 0,
  audio_used INTEGER NOT NULL DEFAULT 0,
  score_avg REAL
);
CREATE TABLE IF NOT EXISTS page_visits (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  session_id  TEXT,
  entered_at  TEXT NOT NULL,
  left_at     TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  scroll_activity REAL,
  check_done  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS audio_tracks (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  artist        TEXT,
  source        TEXT NOT NULL,
  path_or_url   TEXT NOT NULL,
  duration_s    INTEGER NOT NULL DEFAULT 0,
  format        TEXT,
  added_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS playlists (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id  TEXT NOT NULL,
  track_id     TEXT NOT NULL,
  order_index  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (playlist_id, track_id)
);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_providers (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,
  api_key     TEXT NOT NULL DEFAULT '',
  base_url    TEXT,
  model       TEXT,
  enabled     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (
  id          TEXT PRIMARY KEY,
  provider    TEXT NOT NULL,
  model       TEXT NOT NULL,
  operation   TEXT NOT NULL,
  tokens_in   INTEGER NOT NULL DEFAULT 0,
  tokens_out  INTEGER NOT NULL DEFAULT 0,
  cached      INTEGER NOT NULL DEFAULT 0,
  latency_ms  INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge_maps (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  expanded    TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notes (
  id               TEXT PRIMARY KEY,
  document_id      TEXT NOT NULL,
  title            TEXT NOT NULL,
  content          TEXT NOT NULL,
  user_instruction TEXT,
  selected_text    TEXT,
  page_number      INTEGER,
  chapter_title    TEXT,
  tags             TEXT,
  order_index      INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS engineer_projects (
  id                     TEXT PRIMARY KEY,
  document_id            TEXT NOT NULL,
  title                  TEXT NOT NULL,
  tagline                TEXT,
  tech_stack             TEXT NOT NULL,
  difficulty             TEXT NOT NULL,
  user_level             TEXT,
  weak_concepts_targeted TEXT,
  questions_addressed    TEXT,
  overview               TEXT NOT NULL,
  why_this_project       TEXT,
  architecture_diagram   TEXT,
  milestones_json        TEXT NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'in_progress',
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_engineer_projects_doc ON engineer_projects (document_id, created_at DESC);
`

export async function getDB(): Promise<SqlJsDb> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: () => '/sql-wasm.wasm',
      })
      const saved = await forage.getItem<Uint8Array>('deniz.db')
      const db = saved ? new SQL.Database(saved) : new SQL.Database()
      db.run(SCHEMA)
      // sql-wasm only ever runs CREATE TABLE IF NOT EXISTS, so columns added
      // to SCHEMA after a user's database was created need an explicit,
      // idempotent ALTER. `model` was added for per-provider model ids.
      try {
        db.run('ALTER TABLE ai_providers ADD COLUMN model TEXT')
      } catch {
        /* column already present */
      }
      try {
        db.run(`CREATE TABLE IF NOT EXISTS engineer_projects (
          id                     TEXT PRIMARY KEY,
          document_id            TEXT NOT NULL,
          title                  TEXT NOT NULL,
          tagline                TEXT,
          tech_stack             TEXT NOT NULL,
          difficulty             TEXT NOT NULL,
          user_level             TEXT,
          weak_concepts_targeted TEXT,
          questions_addressed    TEXT,
          overview               TEXT NOT NULL,
          why_this_project       TEXT,
          architecture_diagram   TEXT,
          milestones_json        TEXT NOT NULL,
          status                 TEXT NOT NULL DEFAULT 'in_progress',
          created_at             TEXT NOT NULL,
          updated_at             TEXT NOT NULL
        )`)
        db.run('CREATE INDEX IF NOT EXISTS idx_engineer_projects_doc ON engineer_projects (document_id, created_at DESC)')
      } catch {
        /* table already present */
      }
      await persist(db)
      return { db }
    })()
  }
  const { db } = await dbPromise
  return db
}

export async function persist(db: SqlJsDb): Promise<void> {
  const data = db.export()
  await forage.setItem('deniz.db', data)
}

function uid(): string {
  return crypto.randomUUID()
}

export function now(): string {
  return new Date().toISOString()
}

export interface ExecuteResult {
  changes: number
  lastInsertRowid: number
}

export async function exec(sql: string, params: unknown[] = []): Promise<ExecuteResult> {
  const db = await getDB()
  db.run(sql, params as never[])
  const changes = db.getRowsModified()
  await persist(db)
  return { changes, lastInsertRowid: changes }
}

export async function queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDB()
  const stmt = db.prepare(sql)
  stmt.bind(params as never[])
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await queryAll<T>(sql, params)
  return rows[0] ?? null
}

export const genId = uid
export const timestamp = now