import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "helmet_ai.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    email        TEXT UNIQUE NOT NULL,
    password     TEXT NOT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS jobs (
    id                 TEXT PRIMARY KEY,
    user_email         TEXT NOT NULL,
    original_name      TEXT NOT NULL,
    filename           TEXT NOT NULL,
    status             TEXT DEFAULT 'queued',
    progress           INTEGER DEFAULT 0,
    total_riders       INTEGER DEFAULT 0,
    with_helmet        INTEGER DEFAULT 0,
    without_helmet     INTEGER DEFAULT 0,
    compliance_rate    REAL DEFAULT 0.0,
    processed_filename TEXT,
    zip_filename       TEXT,
    violation_shots    INTEGER DEFAULT 0,
    error_msg          TEXT,
    created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_email) REFERENCES users(email)
);
"""

# Safe migrations for users upgrading from older versions
MIGRATIONS = [
    "ALTER TABLE jobs ADD COLUMN zip_filename TEXT",
    "ALTER TABLE jobs ADD COLUMN violation_shots INTEGER DEFAULT 0",
    "ALTER TABLE jobs ADD COLUMN with_helmet INTEGER DEFAULT 0",
]

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.executescript(SCHEMA)
    conn.commit()
    for m in MIGRATIONS:
        try:
            conn.execute(m)
            conn.commit()
        except Exception:
            pass   # column already exists — safe to ignore
    conn.close()
    print(f"[DB] Ready at {DB_PATH}")
