# CINEMAX — Telegram Movie & TV Bot

CINEMAX is a bilingual Arabic/French Telegram discovery bot powered by the TMDB API.

## Features

- Search movies and TV series by title.
- View descriptions, release dates, genres, ratings and posters.
- Open official YouTube trailers when TMDB lists one.
- View Tunisia watch-provider availability when TMDB has data for the title.
- Browse weekly trending titles, top-rated movies and movie genres.
- Admin-only private catalog for files the administrator is legally authorized to distribute.
- SQLite user/language settings and catalog metadata.
- Render Background Worker configuration and automated Python checks.

## Legal and attribution notes

CINEMAX does not scrape piracy websites or provide unauthorized downloads. Only add media you own or are licensed to distribute.

This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB data and images are subject to the applicable TMDB terms. The free developer API is for non-commercial use with attribution; contact TMDB for a commercial license before using this project primarily to generate revenue.

Watch-provider availability is supplied through TMDB's JustWatch partnership. When displaying this data, retain the required JustWatch attribution and link provided by TMDB.

## Requirements

- Python 3.12+
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- TMDB API key from a TMDB account
- Your numeric Telegram user ID for admin access

## Local setup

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

Never commit `.env` or share your Telegram token in chat.

## Commands

- `/start` — open CINEMAX.
- `/help` — show the main menu.
- `/addmovie` — admin-only: instructions for adding an authorized video/document.
- `/stats` — admin-only: user and library counts.
- `/remove ID` — admin-only: remove a library entry.
- `/broadcast TEXT` — admin-only: send an announcement.
- `/cancel` — cancel a title search.

The library stores Telegram file references. It is not a public movie-download feature.

## Render deployment

The repository root contains `render.yaml`, configured for a single Background Worker with the project root set to `cinemax-bot`.

1. In Render, create a Blueprint from this GitHub repository.
2. Add `TELEGRAM_BOT_TOKEN`, `TMDB_API_KEY` and `ADMIN_ID` as secret/environment values in Render.
3. Keep one worker instance because the bot uses Telegram long polling.
4. Confirm that the persistent disk is mounted at `/var/data`.
5. Review the service logs and confirm the worker starts successfully.

A deployment is not complete until Render shows the worker as live and the bot responds to `/start`.

## Tests

Run from `cinemax-bot`:

```bash
python -m compileall -q cinemax
python -m pytest -q
```

GitHub Actions runs these checks automatically for changes to this project.
