# CINEMAX — Authorized catalog integration

This integration is intentionally **API-only**. CINEMAX does not scrape QFilm,
CIMA TN, or other webpages, extract hidden media URLs, bypass DRM, or evade
site restrictions.

## What is prepared

The optional adapter lives in `cinemax/catalog.py`. It is disabled by default.
It becomes active only when the catalog owner supplies an official HTTPS API
search endpoint and authorizes the exact playback/rebroadcast method.

## Required Render environment variables

- `AUTHORIZED_CATALOG_SEARCH_URL`: official HTTPS search endpoint.
- `AUTHORIZED_CATALOG_API_KEY`: optional bearer token, if the owner requires it.
  Keep this value private; never send it in chat or commit it to GitHub.
- `AUTHORIZED_CATALOG_TIMEOUT`: optional request timeout in seconds (default 12).

CINEMAX sends a GET request to the configured endpoint with the query parameter
`q` and an `Accept: application/json` header. If configured, the API key is
sent as `Authorization: Bearer …`.

## Expected response format

The endpoint should return JSON in this shape:

```json
{
  "results": [
    {
      "title": "Example film",
      "year": "2026",
      "synopsis": "Short description",
      "poster_url": "https://cdn.example.org/poster.jpg",
      "video_url": "https://cdn.example.org/authorized-video.mp4",
      "embed_url": null
    }
  ]
}
```

Each result must include either an owner-authorized direct `video_url` or an
owner-authorized `embed_url`. All URLs must use HTTPS. The direct video URL
must be suitable for Telegram's supported media-fetching flow; an ordinary
movie webpage URL is not a video URL. An embed URL is for a supported in-app
web playback experience and is not automatically downloadable as a Telegram
video.

## Still required before enabling playback

1. The owner confirms that the API and the specific Telegram playback or
   rebroadcast method are included in the permission.
2. The owner supplies the endpoint contract and a test response (secrets removed).
3. We verify the video delivery format, access lifetime, file size, and Telegram
   compatibility.
4. Only then is the adapter connected to user search and the playback handler.

Until these are available, the existing TMDB search/details and authorized
admin-upload library continue to work. No private owner material is needed in
GitHub.
