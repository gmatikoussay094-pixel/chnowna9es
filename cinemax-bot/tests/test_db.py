import sqlite3

from cinemax.db import Database


def test_database_migrates_legacy_library_table(tmp_path):
    db_path = tmp_path / "legacy.sqlite"
    with sqlite3.connect(db_path) as conn:
        conn.execute(
            """CREATE TABLE movie_library (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                file_id TEXT NOT NULL UNIQUE,
                media_type TEXT NOT NULL DEFAULT 'video',
                added_by INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"""
        )
        conn.execute(
            "INSERT INTO movie_library(title,file_id,added_by) VALUES(?,?,?)",
            ("Legacy title", "legacy-file-id", 1),
        )

    db = Database(str(db_path))
    item = db.find_library_by_tmdb_id(123)
    assert item is None
    with db.connect() as conn:
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(movie_library)")}
    assert "tmdb_id" in columns


def test_library_tmdb_link_and_official_channel_allowlist(tmp_path):
    db = Database(str(tmp_path / "cinemax.sqlite"))
    db.add_library("Film", "", "telegram-file-id", "video", 1, tmdb_id=42)
    assert db.find_library_by_tmdb_id(42)["file_id"] == "telegram-file-id"

    db.add_official_youtube_channel("UC1234567890", 1)
    assert db.official_youtube_channels() == ["UC1234567890"]
    assert db.remove_official_youtube_channel("UC1234567890") is True
    assert db.official_youtube_channels() == []


def test_rate_limit_and_verified_archive_registry(tmp_path):
    db = Database(str(tmp_path / "cinemax.sqlite"))
    assert db.allow_request(10, limit=1, window_seconds=60) is True
    assert db.allow_request(10, limit=1, window_seconds=60) is False
    db.verify_archive_item(
        "public-domain-id",
        "Public domain title",
        "https://example.org/rights-evidence",
        1,
    )
    assert db.verified_archive_items()[0]["identifier"] == "public-domain-id"
    assert db.unverify_archive_item("public-domain-id") is True
