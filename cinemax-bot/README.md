# CINEMAX — Telegram Movie & TV Bot

CINEMAX is a bilingual Arabic/French Telegram discovery bot powered by TMDB.

## Features

- Search movies and TV series in Arabic or French, with selectable TMDB results.
- Display poster, release year, TMDB rating, synopsis and official trailer.
- Ordered viewing lookup: private Telegram `file_id` library → administrator-verified public-domain Internet Archive items → YouTube results from administrator-approved official channels → TMDB Watch Providers for Tunisia (TN), with JustWatch attribution.
- Browse weekly trending titles, top-rated movies, Tunisian titles and genres.
- Admin-only catalog management, official YouTube channel allowlist and manually reviewed public-domain item registry.
- SQLite migrations, bounded in-memory TMDB cache and per-user request limits.
- Existing webhook deployment retained; optional Render Background Worker configuration is provided separately.

## Viewing-source rules

1. **Private library:** only media uploaded by an administrator and linked to a TMDB ID is sent using Telegram's stored `file_id`. CINEMAX does not download or store video files on its server. Files above 50 MB are rejected because they may exceed Telegram Bot API cloud sending limits.
2. **Internet Archive:** results are considered only when an administrator has manually reviewed the public-domain status and added the identifier to the allowlist. Archive metadata is uploader-supplied and is not legal proof by itself. Use `/archive_verify` only after checking reliable rights evidence.
3. **YouTube:** the YouTube Data API searches only channel IDs explicitly approved by an administrator. CINEMAX returns the official YouTube watch link; it does not download or extract video streams.
4. **TMDB / JustWatch:** Tunisia watch-provider availability is shown as the final fallback. Availability data and the supplied JustWatch link may be incomplete or change.

CINEMAX does not scrape piracy websites, extract hidden media URLs, bypass DRM/paywalls, or redistribute unauthorized content.

## Requirements

- Python 3.12+
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- TMDB API key from a TMDB account
- Numeric Telegram user ID(s) in `ADMIN_ID`
- Optional YouTube Data API v3 key in `YOUTUBE_API_KEY`

## Local setup (long polling)

1. Enter the `cinemax-bot` directory.
2. Create a virtual environment and install dependencies:
   ```bash
   python -m venv .venv
   # Windows: .venv\\Scripts\\activate
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```
3. Copy `.env.example` to `.env` and fill in the values locally.
4. Start the bot:
   ```bash
   python -m cinemax.main
   ```

Never commit `.env` or share your Telegram token/API keys in chat.

## User commands

- `/start` — open CINEMAX.
- `/help` — show the main menu.
- `/sources` — show open-film discovery sources.
- `/cancel` — cancel a title search.

## Admin commands

All admin commands are protected by `ADMIN_ID` (comma-separated IDs supported).

- `/addmovie TMDB_ID` — start adding a video linked to a TMDB movie ID; send the video after the command. Optional caption: `TITLE | DESCRIPTION`.
- `/remove ID` — remove a private library entry by its local database ID.
- `/stats` — user and library counts.
- `/broadcast TEXT` — send an announcement.
- `/channel_add UCxxxxxxxx` — approve an official YouTube channel ID.
- `/channel_remove UCxxxxxxxx` — remove an approved channel.
- `/channels` — list approved channel IDs.
- `/archive_verify IDENTIFIER | TITLE | HTTPS_EVIDENCE_URL` — add an Internet Archive item after manual public-domain rights review.
- `/archive_unverify IDENTIFIER` — remove an item from the verified allowlist.

A YouTube channel ID must start with `UC`; use the channel's actual ID, not a display name or unverified handle. The YouTube API key is optional; without it, YouTube discovery is skipped.

## Database and caching

SQLite is the default and existing databases are migrated automatically to add `tmdb_id`, official channel, verified archive and rate-limit tables. TMDB responses are cached in memory for five minutes (bounded to 1,000 entries). Per-user requests are limited to 8 searches or 12 detail requests per 60-second window.

For durable production data, use a persistent disk or a managed PostgreSQL database before relying on the bot for important records. Render's ephemeral filesystem can lose SQLite data on restart/redeploy.

## Render deployment

### Existing webhook Web Service (kept for compatibility)

The existing `render.yaml` remains a Free Web Service using FastAPI + Telegram webhook. Configure:

- `TELEGRAM_BOT_TOKEN`
- `TMDB_API_KEY`
- `YOUTUBE_API_KEY` (optional)
- `ADMIN_ID`
- `WEBHOOK_SECRET`
- Optional authorized-catalog environment variables already documented in `AUTHORIZED_CATALOG_INTEGRATION.md`

The `/health` endpoint remains available. Render Free Web Services may sleep and have ephemeral filesystems.

### Optional Background Worker

An alternative blueprint is available at `render-worker.yaml`. It uses Telegram long polling and starts with `cd cinemax-bot && python -m cinemax.main`. Deploy **either** the webhook Web Service **or** the Background Worker for a given bot token, never both at once, because Telegram cannot use a webhook and long polling simultaneously for the same bot.

Render Background Workers may require a paid instance depending on the current Render plan. Check the price shown in Render before creating one. The worker configuration does not require `WEBHOOK_SECRET`.

## Tests

Run from `cinemax-bot`:

```bash
python -m compileall -q cinemax
python -m pytest -q
```

## TMDB / JustWatch attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB data and images are subject to TMDB terms. The free developer API is for non-commercial use with attribution; contact TMDB for commercial licensing before using this project primarily to generate revenue.

Watch-provider availability is supplied through TMDB's JustWatch partnership. Retain the required JustWatch attribution and provider link.


## CINEMAX Mini App platform

The Telegram Mini App is served by the existing FastAPI webhook service at
`/miniapp`. It adds a mobile-first cinema interface with TMDB discovery,
Arabic-first search, title details, favorites, watch history, community ratings,
a discovery roulette, sponsor placements and cinema-event links.

### Required deployment setting

Set `MINI_APP_URL` to the public HTTPS URL of the deployed service plus
`/miniapp`, for example `https://your-service.onrender.com/miniapp`.
The bot adds an **🍿 افتح CINEMAX** Web App button to its start menu.

The API verifies Telegram's signed WebApp `initData` on every personalized
request. Do not disable this check or accept a user ID supplied by the browser.

### Partner and admin commands

- `/sponsor_add TITLE | DESCRIPTION | IMAGE_HTTPS_URL_OR_- | TARGET_HTTPS_URL`
- `/sponsor_remove ID`
- `/event_add TITLE | VENUE | DATE_OR_TIME | OFFICIAL_TICKET_HTTPS_URL`
- `/event_remove ID`
- `/vip_grant TELEGRAM_USER_ID DAYS` (manual complimentary/test access only)

Sponsor placements are labelled as advertising/partnerships in the Mini App.
Event ticket links must point to the event organizer or authorized ticket seller.
Do not use the sponsor feature for undisclosed paid endorsements.

### Commercial features and limitations

The current branch provides foundations for sponsor placements, partner event
referrals, VIP-interest tracking, user engagement analytics, favorites and
reviews. It does **not** process card payments, sell gift cards, create paid
subscriptions, or guarantee affiliate commissions. Those require a selected
payment/affiliate provider, legal review, provider approval and explicit
commercial terms. VIP access is granted manually by an administrator for
testing or complimentary access until a compliant billing integration is added.

TMDB is used for discovery and metadata, not as a video source. Playback remains
limited to administrator-owned files and content for which CINEMAX has explicit
streaming/rebroadcast rights. TMDB commercial use and image attribution must be
reviewed before monetizing the platform.
