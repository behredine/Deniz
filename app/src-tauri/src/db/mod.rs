//! Database layer — schema, migrations, and connection management.
//!
//! SQLite is used for all local persistence. Each application data file
//! lives under the platform app-data directory. Documents stay on the
//! user's filesystem; the database stores only metadata, parsed text,
//! structure, and learning history.

pub mod commands;
pub mod schema;

use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Db {
    pub conn: Mutex<Connection>,
}

impl Db {
    pub fn open(app_dir: &PathBuf) -> anyhow::Result<Self> {
        std::fs::create_dir_all(app_dir)?;
        let path = app_dir.join("deniz.db");
        let conn = Connection::open(&path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "busy_timeout", "5000")?;
        let db = Db { conn: Mutex::new(conn) };
        migrations::run(&db)?;
        Ok(db)
    }
}

pub mod migrations {
    use super::*;

    pub fn run(db: &Db) -> anyhow::Result<()> {
        let conn = db.conn.lock().unwrap();

        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap_or(0);

        if version < 1 {
            conn.execute_batch(schema::MIGRATION_001)?;
        }
        if version < 2 {
            let _ = conn.execute_batch(schema::MIGRATION_002);
        }
        if version < 3 {
            let _ = conn.execute_batch(schema::MIGRATION_003);
        }
        Ok(())
    }
}