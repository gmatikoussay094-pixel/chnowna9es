from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    telegram_token: str
    tmdb_api_key: str
    admin_ids: frozenset[int]
    database_path: str = "cinemax.db"
    log_level: str = "INFO"
    youtube_api_key: str = ""

    @classmethod
    def from_env(cls) -> "Settings":
        token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        api_key = os.getenv("TMDB_API_KEY", "").strip()
        if not token or token == "replace_me":
            raise RuntimeError("TELEGRAM_BOT_TOKEN is required")
        if not api_key or api_key == "replace_me":
            raise RuntimeError("TMDB_API_KEY is required")
        raw_ids = os.getenv("ADMIN_ID", "")
        ids = frozenset(int(x.strip()) for x in raw_ids.split(",") if x.strip().isdigit())
        if not ids:
            raise RuntimeError("ADMIN_ID must contain at least one numeric Telegram user ID")
        return cls(
            telegram_token=token,
            tmdb_api_key=api_key,
            admin_ids=ids,
            database_path=os.getenv("DATABASE_PATH", "cinemax.db"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            youtube_api_key=os.getenv("YOUTUBE_API_KEY", "").strip(),
        )
