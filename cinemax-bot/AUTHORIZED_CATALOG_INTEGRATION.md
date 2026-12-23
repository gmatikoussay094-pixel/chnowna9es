# CINEMAX — Authorized catalog integration

This integration is API-only. CINEMAX does not scrape webpages, extract hidden
media URLs, bypass DRM, or evade site restrictions.

## What is prepared

The adapter in `cinemax/catalog.py` is disabled by default. It becomes active
only when the catalog owner supplies an official HTTPS API search endpoint and
authorizes the exact Telegram playback/rebroadcast method.

## Required Render environment variables

- `AUTHORIZED_CATALOG_SEARCH_URL`: official HTTPS search endpoint.
- `AUTHORIZED_CATALOG_API_KEY`: optional bearer token. Keep it private; never
  send it in chat or commit it to GitHub.
- `AUTHORIZED_CATALOG_TIMEOUT`: optional timeout in seconds (default 12).

CINEMAX sends a GET request with query parameter `q` and an
`Accept: application/json` header. If configured, the API key is sent as a
Bearer token.

## Expected response format

```json
{
  "results": [
    {
      "title": "Example film",
      "year": "2026",
      "synopsis": "Short description",
      "poster_url": "https://cdn.example.org/poster.jpg",
      "video_url": "https://cdn.example.org/authorized-video.mp4",
      "rating": "PG"
    }
  ]
}
```

Each playable result must include an owner-authorized direct `video_url` and
an explicit `rating` of `G`, `PG`, `TV-G`, or `TV-PG`. All URLs must use
HTTPS. Embed-only pages are not accepted for in-chat playback. The direct
video URL must work with Telegram's `sendVideo` media-fetching flow; an
ordinary movie webpage URL is not a video URL. The bot sends the authorized
video as a Telegram video message, which opens in Telegram's built-in player.
Unknown or unrated content is excluded from this catalog.

## Enabling and testing playback

1. The owner confirms that the API and Telegram playback/rebroadcast method
   are included in the permission.
2. The owner supplies the endpoint contract and a sample response with secrets
   removed.
3. Verify video format, access lifetime, file size, and Telegram compatibility.
4. Configure the Render environment variables and test a small authorized MP4.
5. In the bot, choose "مشاهدة داخل البوت", search for a title, open its details,
   then press "مشاهدة داخل Telegram".

Until the endpoint is configured, the new in-bot catalog menu will explain
that no authorized catalog API is connected. TMDB metadata and the admin-upload
library remain separate features.
