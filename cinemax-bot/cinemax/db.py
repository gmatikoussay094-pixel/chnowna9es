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
 tmdb_id INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS metadata_cache (
 cache_key TEXT PRIMARY KEY, payload TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bot_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS official_youtube_channels (
 channel_id TEXT PRIMARY KEY, added_by INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS verified_archive_items (
 identifier TEXT PRIMARY KEY, title TEXT NOT NULL, evidence_url TEXT NOT NULL,
 verified_by INTEGER NOT NULL, verified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS request_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_library_title ON movie_library(title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_request_events_user_time ON request_events(user_id, created_at);
"""

class Database:
    def __init__(self, path: str):
        self.path = path
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.executescript(SCHEMA)
            columns = {row["name"] for row in conn.execute("PRAGMA table_info(movie_library)")}
            if "tmdb_id" not in columns:
                conn.execute("ALTER TABLE movie_library ADD COLUMN tmdb_id INTEGER")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_library_tmdb_id ON movie_library(tmdb_id)")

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

    def add_library(self, title: str, description: str, file_id: str, media_type: str, admin_id: int, tmdb_id: int | None = None):
        with self.connect() as c:
            c.execute(
                "INSERT INTO movie_library(title,description,file_id,media_type,added_by,tmdb_id) VALUES(?,?,?,?,?,?)",
                (title[:160], description[:1000], file_id, media_type, admin_id, tmdb_id),
            )

    def find_library_by_tmdb_id(self, tmdb_id: int):
        with self.connect() as c:
            return c.execute(
                "SELECT * FROM movie_library WHERE tmdb_id=? ORDER BY created_at DESC LIMIT 1",
                (tmdb_id,),
            ).fetchone()

    def add_official_youtube_channel(self, channel_id: str, admin_id: int):
        with self.connect() as c:
            c.execute(
                "INSERT OR IGNORE INTO official_youtube_channels(channel_id,added_by) VALUES(?,?)",
                (channel_id.strip(), admin_id),
            )

    def remove_official_youtube_channel(self, channel_id: str) -> bool:
        with self.connect() as c:
            cur = c.execute("DELETE FROM official_youtube_channels WHERE channel_id=?", (channel_id.strip(),))
            return cur.rowcount > 0

    def official_youtube_channels(self) -> list[str]:
        with self.connect() as c:
            return [row["channel_id"] for row in c.execute(
                "SELECT channel_id FROM official_youtube_channels ORDER BY created_at"
            )]

    def verify_archive_item(self, identifier: str, title: str, evidence_url: str, admin_id: int):
        with self.connect() as c:
            c.execute(
                """INSERT INTO verified_archive_items(identifier,title,evidence_url,verified_by)
                   VALUES(?,?,?,?)
                   ON CONFLICT(identifier) DO UPDATE SET title=excluded.title,
                   evidence_url=excluded.evidence_url, verified_by=excluded.verified_by,
                   verified_at=CURRENT_TIMESTAMP""",
                (identifier.strip(), title.strip()[:180], evidence_url.strip(), admin_id),
            )

    def unverify_archive_item(self, identifier: str) -> bool:
        with self.connect() as c:
            cur = c.execute("DELETE FROM verified_archive_items WHERE identifier=?", (identifier.strip(),))
            return cur.rowcount > 0

    def verified_archive_items(self):
        with self.connect() as c:
            return c.execute(
                "SELECT identifier,title,evidence_url,verified_by,verified_at FROM verified_archive_items"
            ).fetchall()

    def allow_request(self, user_id: int, limit: int = 8, window_seconds: int = 60) -> bool:
        import time
        now = int(time.time())
        with self.connect() as c:
            c.execute("DELETE FROM request_events WHERE created_at < ?", (now - window_seconds,))
            count = c.execute(
                "SELECT COUNT(*) FROM request_events WHERE user_id=? AND created_at>=?",
                (user_id, now - window_seconds),
            ).fetchone()[0]
            if count >= limit:
                return False
            c.execute("INSERT INTO request_events(user_id,created_at) VALUES(?,?)", (user_id, now))
            return True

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
