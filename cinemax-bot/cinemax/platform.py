"""CINEMAX Mini App persistence and Telegram WebApp authentication."""
from __future__ import annotations

import hashlib
import hmac
import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import parse_qsl


def verify_init_data(init_data: str, bot_token: str, max_age: int = 86400) -> dict:
    """Verify Telegram WebApp initData using the official two-stage HMAC scheme."""
    if not init_data or not bot_token:
        raise ValueError("Missing Telegram WebApp authentication data")
    values = dict(parse_qsl(init_data, keep_blank_values=True))
    supplied_hash = values.pop("hash", "")
    if not supplied_hash:
        raise ValueError("Missing Telegram WebApp hash")
    auth_date = int(values.get("auth_date", "0"))
    now = int(time.time())
    if auth_date <= 0 or auth_date > now + 60 or now - auth_date > max_age:
        raise ValueError("Expired Telegram WebApp authentication data")
    data_check_string = "\n".join(f"{key}={value}" for key, value in sorted(values.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    calculated = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calculated, supplied_hash):
        raise ValueError("Invalid Telegram WebApp signature")
    user_raw = values.get("user", "")
    try:
        user = json.loads(user_raw)
        user_id = int(user["id"])
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise ValueError("Invalid Telegram user payload") from exc
    if user_id <= 0:
        raise ValueError("Invalid Telegram user")
    return {"id": user_id, "username": user.get("username"), "first_name": user.get("first_name", "")}


class PlatformStore:
    def __init__(self, path: str):
        self.path = path
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as conn:
            conn.executescript("""
            CREATE TABLE IF NOT EXISTS favorites (
              user_id INTEGER NOT NULL, media_type TEXT NOT NULL, tmdb_id INTEGER NOT NULL,
              title TEXT NOT NULL, poster_path TEXT, added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY(user_id, media_type, tmdb_id));
            CREATE TABLE IF NOT EXISTS watch_history (
              user_id INTEGER NOT NULL, media_type TEXT NOT NULL, tmdb_id INTEGER NOT NULL,
              title TEXT NOT NULL, poster_path TEXT, watched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY(user_id, media_type, tmdb_id));
            CREATE TABLE IF NOT EXISTS reviews (
              id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
              media_type TEXT NOT NULL, tmdb_id INTEGER NOT NULL, rating INTEGER NOT NULL,
              body TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(user_id, media_type, tmdb_id));
            CREATE TABLE IF NOT EXISTS sponsors (
              id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
              image_url TEXT, target_url TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS partner_events (
              id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, venue TEXT NOT NULL DEFAULT '',
              starts_at TEXT, ticket_url TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS vip_memberships (
              user_id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'inactive',
              expires_at TEXT, source TEXT NOT NULL DEFAULT 'manual');
            CREATE TABLE IF NOT EXISTS platform_events (
              id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, event_type TEXT NOT NULL,
              reference TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE INDEX IF NOT EXISTS idx_history_user_time ON watch_history(user_id, watched_at DESC);
            CREATE INDEX IF NOT EXISTS idx_platform_events_type ON platform_events(event_type, created_at);
            """)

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

    def toggle_favorite(self, user_id: int, media: str, item_id: int, title: str, poster: str | None):
        with self.connect() as c:
            row = c.execute("SELECT 1 FROM favorites WHERE user_id=? AND media_type=? AND tmdb_id=?", (user_id, media, item_id)).fetchone()
            if row:
                c.execute("DELETE FROM favorites WHERE user_id=? AND media_type=? AND tmdb_id=?", (user_id, media, item_id))
                return False
            c.execute("INSERT INTO favorites(user_id,media_type,tmdb_id,title,poster_path) VALUES(?,?,?,?,?)", (user_id, media, item_id, title[:180], poster))
            return True

    def favorites(self, user_id: int):
        with self.connect() as c:
            return [dict(r) for r in c.execute("SELECT * FROM favorites WHERE user_id=? ORDER BY added_at DESC LIMIT 100", (user_id,))]

    def record_watch(self, user_id: int, media: str, item_id: int, title: str, poster: str | None):
        with self.connect() as c:
            c.execute("""INSERT INTO watch_history(user_id,media_type,tmdb_id,title,poster_path)
                VALUES(?,?,?,?,?) ON CONFLICT(user_id,media_type,tmdb_id) DO UPDATE SET
                title=excluded.title, poster_path=excluded.poster_path, watched_at=CURRENT_TIMESTAMP""",
                (user_id, media, item_id, title[:180], poster))

    def history(self, user_id: int):
        with self.connect() as c:
            return [dict(r) for r in c.execute("SELECT * FROM watch_history WHERE user_id=? ORDER BY watched_at DESC LIMIT 30", (user_id,))]

    def save_review(self, user_id: int, media: str, item_id: int, rating: int, body: str):
        with self.connect() as c:
            c.execute("""INSERT INTO reviews(user_id,media_type,tmdb_id,rating,body) VALUES(?,?,?,?,?)
                ON CONFLICT(user_id,media_type,tmdb_id) DO UPDATE SET rating=excluded.rating,
                body=excluded.body, created_at=CURRENT_TIMESTAMP""",
                (user_id, media, item_id, rating, body[:500]))

    def reviews(self, media: str, item_id: int):
        with self.connect() as c:
            return [dict(r) for r in c.execute(
                "SELECT rating,body,created_at FROM reviews WHERE media_type=? AND tmdb_id=? ORDER BY created_at DESC LIMIT 30",
                (media, item_id))]

    def active_sponsors(self):
        with self.connect() as c:
            return [dict(r) for r in c.execute("SELECT id,title,description,image_url,target_url FROM sponsors WHERE active=1 ORDER BY id DESC LIMIT 10")]

    def active_events(self):
        with self.connect() as c:
            return [dict(r) for r in c.execute("SELECT id,title,venue,starts_at,ticket_url FROM partner_events WHERE active=1 ORDER BY starts_at LIMIT 20")]

    def track(self, user_id: int, event_type: str, reference: str = ""):
        with self.connect() as c:
            c.execute("INSERT INTO platform_events(user_id,event_type,reference) VALUES(?,?,?)",
                      (user_id, event_type[:40], reference[:240]))

    def vip_status(self, user_id: int):
        with self.connect() as c:
            row = c.execute("SELECT status,expires_at FROM vip_memberships WHERE user_id=?", (user_id,)).fetchone()
            return dict(row) if row else {"status": "inactive", "expires_at": None}

    def grant_vip(self, user_id: int, expires_at: str, source: str = "manual"):
        with self.connect() as c:
            c.execute("""INSERT INTO vip_memberships(user_id,status,expires_at,source) VALUES(?,'active',?,?)
                ON CONFLICT(user_id) DO UPDATE SET status='active',expires_at=excluded.expires_at,source=excluded.source""",
                (user_id, expires_at, source))

    def add_sponsor(self, title: str, description: str, image_url: str | None, target_url: str):
        with self.connect() as c:
            c.execute("INSERT INTO sponsors(title,description,image_url,target_url) VALUES(?,?,?,?)",
                      (title[:160], description[:500], image_url, target_url))

    def remove_sponsor(self, sponsor_id: int):
        with self.connect() as c:
            cur = c.execute("UPDATE sponsors SET active=0 WHERE id=?", (sponsor_id,))
            return cur.rowcount > 0

    def add_event(self, title: str, venue: str, starts_at: str, ticket_url: str):
        with self.connect() as c:
            c.execute("INSERT INTO partner_events(title,venue,starts_at,ticket_url) VALUES(?,?,?,?)",
                      (title[:160], venue[:160], starts_at[:80], ticket_url))

    def remove_event(self, event_id: int):
        with self.connect() as c:
            cur = c.execute("UPDATE partner_events SET active=0 WHERE id=?", (event_id,))
            return cur.rowcount > 0
