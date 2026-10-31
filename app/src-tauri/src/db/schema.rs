//! SQLite schema definitions, organized by migration.

pub const MIGRATION_001: &str = r#"
-- ─────────────────────────────────────────────────────────────
-- 001: Initial schema
-- ─────────────────────────────────────────────────────────────

PRAGMA user_version = 1;

-- ── Documents ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  author        TEXT,
  format        TEXT NOT NULL,               -- pdf | epub | docx | pptx | txt
  file_path     TEXT NOT NULL,
  file_size     INTEGER NOT NULL DEFAULT 0,
  pages         INTEGER NOT NULL DEFAULT 0,
  word_count    INTEGER NOT NULL DEFAULT 0,
  language      TEXT,
  cover         TEXT,
  status        TEXT NOT NULL DEFAULT 'indexed', -- indexed | processing | failed
  processing_error TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  last_opened_at TEXT,
  last_page     INTEGER NOT NULL DEFAULT 0,
  completion    REAL NOT NULL DEFAULT 0,     -- 0.0 – 1.0
  chapters_done INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT                          -- raw document metadata
);

CREATE INDEX idx_documents_updated ON documents (updated_at DESC);

-- ── Document structure ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS document_sections (
  id           TEXT PRIMARY KEY,
  document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  parent_id    TEXT REFERENCES document_sections(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  level        INTEGER NOT NULL DEFAULT 0,    -- 0=book 1=chapter 2=section 3=subsection
  start_page   INTEGER,
  end_page     INTEGER,
  start_offset INTEGER NOT NULL DEFAULT 0,
  end_offset   INTEGER NOT NULL DEFAULT 0,
  depth        INTEGER NOT NULL DEFAULT 0,
  order_index  INTEGER NOT NULL DEFAULT 0,
  word_count   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_sections_doc ON document_sections (document_id, order_index);
CREATE INDEX idx_sections_parent ON document_sections (parent_id);

-- ── Pages ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS document_pages (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  text        TEXT NOT NULL DEFAULT '',
  char_count  INTEGER NOT NULL DEFAULT 0,
  word_count  INTEGER NOT NULL DEFAULT 0,
  section_id  TEXT REFERENCES document_sections(id) ON DELETE SET NULL
);
CREATE INDEX idx_pages_doc ON document_pages (document_id, page_number);

-- ── Content chunks (for lightweight retrieval) ───────────────
CREATE TABLE IF NOT EXISTS document_chunks (
  id           TEXT PRIMARY KEY,
  document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section_id   TEXT REFERENCES document_sections(id) ON DELETE SET NULL,
  page_number  INTEGER,
  chunk_index  INTEGER NOT NULL DEFAULT 0,
  text         TEXT NOT NULL,
  char_count   INTEGER NOT NULL DEFAULT 0,
  keywords     TEXT                          -- JSON array of keyword hints
);
CREATE INDEX idx_chunks_doc ON document_chunks (document_id, chunk_index);
CREATE INDEX idx_chunks_section ON document_chunks (section_id);

-- ── Concepts & knowledge map ─────────────────────────────────
CREATE TABLE IF NOT EXISTS concepts (
  id            TEXT PRIMARY KEY,
  document_id   TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section_id    TEXT REFERENCES document_sections(id) ON DELETE SET NULL,
  parent_id     TEXT REFERENCES concepts(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  definition    TEXT,
  level         INTEGER NOT NULL DEFAULT 0, -- follows section 9 levels
  importance    REAL NOT NULL DEFAULT 0.5,
  page_number   INTEGER,
  order_index   INTEGER NOT NULL DEFAULT 0,
  depth         INTEGER NOT NULL DEFAULT 0,
  cache_state   TEXT NOT NULL DEFAULT 'generated' -- generated | lazy | pending
);
CREATE INDEX idx_concepts_doc ON concepts (document_id, depth, order_index);

CREATE TABLE IF NOT EXISTS concept_relations (
  id          TEXT PRIMARY KEY,
  source_id   TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  target_id   TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  relation    TEXT NOT NULL, -- 'extends' | 'part_of' | 'uses' | 'contrast' | 'related'
  strength    REAL NOT NULL DEFAULT 1.0
);
CREATE INDEX idx_relations_source ON concept_relations (source_id);

-- ── Semantic embeddings (optional, used when useful) ─────────
CREATE TABLE IF NOT EXISTS embeddings (
  chunk_id     TEXT PRIMARY KEY REFERENCES document_chunks(id) ON DELETE CASCADE,
  document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  vector       BLOB NOT NULL,
  dims         INTEGER NOT NULL,
  created_at   TEXT NOT NULL
);

-- ── Learning ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS questions (
  id          TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES document_sections(id) ON DELETE CASCADE,
  page_number INTEGER,
  user_text   TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  has_answer  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_questions_doc ON questions (document_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id          TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL,              -- user | assistant | system
  content         TEXT NOT NULL,
  context_json    TEXT,                       -- what retrieval context was used
  tokens_in       INTEGER NOT NULL DEFAULT 0,
  tokens_out      INTEGER NOT NULL DEFAULT 0,
  model           TEXT,
  provider        TEXT,
  created_at      TEXT NOT NULL
);
CREATE INDEX idx_messages_conv ON messages (conversation_id, created_at);

-- ── Quizzes ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS quizzes (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES document_sections(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL,                  -- comprehension | chapter | quick | custom
  difficulty  TEXT NOT NULL DEFAULT 'auto',
  source_json TEXT,                           -- generation metadata
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id           TEXT PRIMARY KEY,
  quiz_id      TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  concept_id   TEXT REFERENCES concepts(id) ON DELETE SET NULL,
  question     TEXT NOT NULL,
  options      TEXT NOT NULL,                 -- JSON array of option strings
  correct_idx  INTEGER NOT NULL,
  explanation  TEXT,
  order_index  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_quizq_quiz ON quiz_questions (quiz_id, order_index);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id            TEXT PRIMARY KEY,
  quiz_id       TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  document_id   TEXT REFERENCES documents(id) ON DELETE CASCADE,
  session_id    TEXT REFERENCES study_sessions(id) ON DELETE SET NULL,
  score         REAL NOT NULL DEFAULT 0,      -- 0.0 – 1.0
  total         INTEGER NOT NULL DEFAULT 0,
  correct       INTEGER NOT NULL DEFAULT 0,
  answers_json  TEXT,                         -- per-question: chosen idx + correct
  completed_at  TEXT NOT NULL
);
CREATE INDEX idx_attempts_quiz ON quiz_attempts (quiz_id, completed_at DESC);

-- ── Learner model ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS learning_evidence (
  id          TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  concept_id  TEXT REFERENCES concepts(id) ON DELETE CASCADE,
  quiz_id     TEXT REFERENCES quizzes(id) ON DELETE CASCADE,
  question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,                  -- quiz_answer | asked | explained | page_visit | comprehension | review
  value       REAL,                           -- e.g. 1.0 correct / 0.0 wrong
  detail      TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_evidence_concept ON learning_evidence (concept_id, created_at DESC);
CREATE INDEX idx_evidence_doc ON learning_evidence (document_id, created_at DESC);

CREATE TABLE IF NOT EXISTS learner_concept_state (
  concept_id       TEXT PRIMARY KEY REFERENCES concepts(id) ON DELETE CASCADE,
  confidence       REAL NOT NULL DEFAULT 0.5, -- 0.0 – 1.0
  times_asked      INTEGER NOT NULL DEFAULT 0,
  quiz_correct     INTEGER NOT NULL DEFAULT 0,
  quiz_total       INTEGER NOT NULL DEFAULT 0,
  explanations     INTEGER NOT NULL DEFAULT 0,
  times_missed     INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at TEXT,
  next_review_at   TEXT
);
CREATE INDEX idx_learner_conf ON learner_concept_state (confidence);

-- ── Study sessions ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS study_sessions (
  id          TEXT PRIMARY KEY,
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES document_sections(id) ON DELETE CASCADE,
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

-- ── Page visits / reading attention ──────────────────────────
CREATE TABLE IF NOT EXISTS page_visits (
  id          TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  session_id  TEXT REFERENCES study_sessions(id) ON DELETE SET NULL,
  entered_at  TEXT NOT NULL,
  left_at     TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  scroll_activity REAL,                       -- engagement proxy 0-1
  check_done  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_visits_doc ON page_visits (document_id, page_number, entered_at);

-- ── Audio ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audio_tracks (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  artist        TEXT,
  source        TEXT NOT NULL,                -- local | url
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
  playlist_id  TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  track_id     TEXT NOT NULL REFERENCES audio_tracks(id) ON DELETE CASCADE,
  order_index  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (playlist_id, track_id)
);

-- ── Settings / provider config ───────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_providers (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,                  -- openai | anthropic | google | openrouter | groq | custom
  api_key     TEXT NOT NULL DEFAULT '',       -- encrypted via OS keychain where possible
  base_url    TEXT,
  enabled     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id          TEXT PRIMARY KEY,
  provider    TEXT NOT NULL,
  model       TEXT NOT NULL,
  operation   TEXT NOT NULL,                  -- chat | quiz_gen | concept_extract | summary | notebook
  tokens_in   INTEGER NOT NULL DEFAULT 0,
  tokens_out  INTEGER NOT NULL DEFAULT 0,
  cached      INTEGER NOT NULL DEFAULT 0,     -- cache hit
  latency_ms  INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_usage_time ON ai_usage (created_at DESC);

-- ── Comprehension check state (per page) ─────────────────────
ALTER TABLE page_visits ADD COLUMN check_config TEXT;

PRAGMA user_version = 1;
"#;

pub const MIGRATION_002: &str = r#"
ALTER TABLE ai_providers ADD COLUMN model TEXT;
PRAGMA user_version = 2;
"#;

pub const MIGRATION_003: &str = r#"
CREATE TABLE IF NOT EXISTS engineer_projects (
  id                     TEXT PRIMARY KEY,
  document_id            TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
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
PRAGMA user_version = 3;
"#;