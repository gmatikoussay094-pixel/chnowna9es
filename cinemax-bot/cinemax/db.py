import sqlite3
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
 user_id INTEGER PRIMARY KEY, username TEXT, language TEXT NOT NULL DEFAULT 'fr',
 joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS movie_library (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT DEFAULT '',
 file_id TEXT NOT NULL UNIQUE, media_type TEXT NOT NULL DEFAULT 'video', added_by INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS metadata_cache (
 cache_key TEXT PRIMARY KEY, payload TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bot_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_library_title ON movie_library(title COLLATE NOCASE);
"""

class Database:
    def __init__(self, path: str):
        self.path = path
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as conn:
            conn.executescript(SCHEMA)

    @contextmanager
    def connect(self):
        conn = sqlite3.connect(self.path, timeout=20)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def touch_user(self, user_id: int, username: str | None):
        with self.connect() as c:
            c.execute("INSERT INTO users(user_id,username) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,last_seen=CURRENT_TIMESTAMP", (user_id, username))

    def language(self, user_id: int) -> str:
        with self.connect() as c:
            row = c.execute("SELECT language FROM users WHERE user_id=?", (user_id,)).fetchone()
        return row["language"] if row else "fr"

    def set_language(self, user_id: int, language: str):
        if language not in {"ar", "fr"}: raise ValueError("Unsupported language")
        with self.connect() as c:
            c.execute("INSERT INTO users(user_id,language) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language", (user_id, language))

    def add_library(self, title: str, description: str, file_id: str, media_type: str, admin_id: int):
        with self.connect() as c:
            c.execute("INSERT INTO movie_library(title,description,file_id,media_type,added_by) VALUES(?,?,?,?,?)", (title[:160], description[:1000], file_id, media_type, admin_id))

    def library(self, query: str = ""):
        with self.connect() as c:
            if query:
                return c.execute("SELECT * FROM movie_library WHERE title LIKE ? ORDER BY title LIMIT 30", (f"%{query[:80]}%",)).fetchall()
            return c.execute("SELECT * FROM movie_library ORDER BY created_at DESC LIMIT 30").fetchall()

    def remove_library(self, item_id: int) -> bool:
        with self.connect() as c:
            cur = c.execute("DELETE FROM movie_library WHERE id=?", (item_id,))
            return cur.rowcount > 0

    def stats(self):
        with self.connect() as c:
            users = c.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            items = c.execute("SELECT COUNT(*) FROM movie_library").fetchone()[0]
        return {"users": users, "library": items}

    def user_ids(self):
        with self.connect() as c: return [r[0] for r in c.execute("SELECT user_id FROM users")]
