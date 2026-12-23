"""Adapter for an owner-authorized movie catalog API.

This module deliberately talks only to an official API endpoint configured by
the catalog owner. It does not scrape pages, inspect hidden players, or bypass
site controls. The API must return the documented JSON shape in
AUTHORIZED_CATALOG_INTEGRATION.md.
"""
from __future__ import annotations

import os
from urllib.parse import urlparse

import httpx


class AuthorizedCatalog:
    def __init__(self) -> None:
        self.search_url = os.getenv("AUTHORIZED_CATALOG_SEARCH_URL", "").strip()
        self.api_key = os.getenv("AUTHORIZED_CATALOG_API_KEY", "").strip()
        self.timeout = float(os.getenv("AUTHORIZED_CATALOG_TIMEOUT", "12"))

    @property
    def enabled(self) -> bool:
        if not self.search_url:
            return False
        parsed = urlparse(self.search_url)
        return parsed.scheme == "https" and bool(parsed.netloc)

    async def search(self, query: str) -> list[dict]:
        """Search the owner's API; return normalized, safe catalog entries."""
        if not self.enabled or not query.strip():
            return []

        headers = {"Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        async with httpx.AsyncClient(timeout=self.timeout, follow_redirects=False) as client:
            response = await client.get(
                self.search_url,
                params={"q": query.strip()[:100]},
                headers=headers,
            )
            response.raise_for_status()
            payload = response.json()

        raw_items = payload.get("results", []) if isinstance(payload, dict) else []
        normalized: list[dict] = []
        for item in raw_items[:8]:
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            if not title:
                continue

            video_url = self._https_url(item.get("video_url"))
            # Telegram in-chat playback needs a direct, authorized video file URL.
            # Embed-only pages are intentionally not treated as playable files.
            rating = str(item.get("rating") or "").strip().upper()
            if rating not in {"G", "PG", "TV-G", "TV-PG"} or not video_url:
                continue

            normalized.append({
                "title": title[:160],
                "year": str(item.get("year") or "")[:4],
                "synopsis": str(item.get("synopsis") or "")[:1000],
                "poster_url": self._https_url(item.get("poster_url")),
                "video_url": video_url,
                "rating": rating,
            })
        return normalized

    @staticmethod
    def _https_url(value: object) -> str | None:
        if not isinstance(value, str):
            return None
        value = value.strip()
        parsed = urlparse(value)
        if parsed.scheme != "https" or not parsed.netloc:
            return None
        return value
