"""Ordered, rights-conscious viewing source resolver for CINEMAX."""
from __future__ import annotations

import logging
from urllib.parse import quote

import httpx

log = logging.getLogger(__name__)
YOUTUBE_API = "https://www.googleapis.com/youtube/v3/search"


class ViewingSources:
    def __init__(self, db, open_catalog, youtube_api_key: str = ""):
        self.db = db
        self.open_catalog = open_catalog
        self.youtube_api_key = youtube_api_key.strip()

    async def resolve(self, tmdb_id: int, title: str) -> dict:
        # 1) Private Telegram library: send by Telegram file_id, never re-upload.
        local = self.db.find_library_by_tmdb_id(tmdb_id)
        if local:
            return {"kind": "library", "item": dict(local)}

        # 2) Internet Archive: only items explicitly reviewed and allowlisted by
        # an administrator as public domain. IA uploader metadata alone is not proof.
        verified = {item["identifier"]: dict(item) for item in self.db.verified_archive_items()}
        if verified:
            try:
                candidates = await self.open_catalog.search(title, rows=8)
                for item in candidates:
                    if item["identifier"] in verified:
                        return {
                            "kind": "archive",
                            "item": item,
                            "verification": verified[item["identifier"]],
                        }
            except Exception:
                log.exception("Internet Archive discovery failed")

        # 3) YouTube: search only channel IDs explicitly approved by an admin.
        if self.youtube_api_key:
            channel_ids = self.db.official_youtube_channels()
            for channel_id in channel_ids[:8]:
                try:
                    async with httpx.AsyncClient(timeout=10.0) as client:
                        response = await client.get(
                            YOUTUBE_API,
                            params={
                                "part": "snippet",
                                "type": "video",
                                "channelId": channel_id,
                                "q": title[:100],
                                "maxResults": 3,
                                "safeSearch": "strict",
                                "key": self.youtube_api_key,
                            },
                        )
                        response.raise_for_status()
                        payload = response.json()
                    for result in payload.get("items", []):
                        video_id = (result.get("id") or {}).get("videoId")
                        snippet = result.get("snippet") or {}
                        if video_id:
                            return {
                                "kind": "youtube",
                                "video_id": video_id,
                                "title": str(snippet.get("title") or title)[:180],
                                "channel": str(snippet.get("channelTitle") or channel_id)[:120],
                                "url": "https://www.youtube.com/watch?v=" + quote(video_id, safe=""),
                            }
                except Exception:
                    log.exception("YouTube official-channel search failed for %s", channel_id)

        # 4) TMDB/JustWatch is supplied by the caller as the final fallback.
        return {"kind": "none"}
