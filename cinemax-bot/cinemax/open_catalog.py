"""Search Internet Archive for films carrying an openly stated reuse license.

This lists links to the Archive.org item/player; it does not download, copy, or
re-upload video files. License metadata is uploader-supplied and must be checked
against local law and the exact license terms before redistribution.
"""
from __future__ import annotations

import re
from urllib.parse import quote

import httpx

SEARCH_URL = "https://archive.org/advancedsearch.php"
ALLOWED_LICENSE_MARKERS = (
    "creativecommons.org/licenses/",
    "creativecommons.org/publicdomain/",
    "creativecommons.org/zero/",
)


def _license_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    if value.startswith("https://"):
        normalized = value
    elif value.startswith("http://"):
        normalized = "https://" + value[7:]
    else:
        return None
    if not any(marker in normalized.lower() for marker in ALLOWED_LICENSE_MARKERS):
        return None
    return normalized


def _safe_terms(query: str) -> str:
    # Keep the IA query syntax controlled; only search ordinary title terms.
    terms = re.findall(r"[\w'-]{2,}", query, flags=re.UNICODE)[:8]
    return " ".join(terms)


class OpenFilmCatalog:
    def __init__(self) -> None:
        self.timeout = 15.0

    async def search(self, query: str, rows: int = 8) -> list[dict]:
        terms = _safe_terms(query)
        q = "mediatype:movies AND licenseurl:*"
        if terms:
            q += " AND title:(" + " ".join(terms) + ")"
        params = [
            ("q", q),
            ("fl[]", "identifier"),
            ("fl[]", "title"),
            ("fl[]", "year"),
            ("fl[]", "licenseurl"),
            ("fl[]", "mpaa"),
            ("fl[]", "age_rating"),
            ("fl[]", "content_rating"),
            ("rows", str(max(1, min(rows, 8)))),
            ("page", "1"),
            ("output", "json"),
        ]
        async with httpx.AsyncClient(timeout=self.timeout, follow_redirects=False) as client:
            response = await client.get(SEARCH_URL, params=params)
            response.raise_for_status()
            payload = response.json()

        docs = payload.get("response", {}).get("docs", [])
        results: list[dict] = []
        for doc in docs:
            identifier = str(doc.get("identifier") or "").strip()
            title = str(doc.get("title") or "").strip()
            license_url = _license_url(doc.get("licenseurl"))
            rating = str(
                doc.get("mpaa") or doc.get("age_rating") or doc.get("content_rating") or ""
            ).strip().upper()
            # Teen-safe allowlist: omit unrated and mature/unknown material.
            if rating not in {"G", "PG", "TV-G", "TV-PG"}:
                continue
            if not identifier or not title or not license_url:
                continue
            results.append({
                "identifier": identifier,
                "title": title[:150],
                "year": str(doc.get("year") or "")[:4],
                "rating": rating,
                "license_url": license_url,
                "item_url": f"https://archive.org/details/{quote(identifier, safe='')}",
                "embed_url": f"https://archive.org/embed/{quote(identifier, safe='')}",
            })
        return results
