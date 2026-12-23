# CINEMAX — Telegram Movie & TV Bot

CINEMAX is a bilingual Arabic/French Telegram discovery bot powered by the TMDB API.

## Features

- Search movies and TV series by title.
- View descriptions, release dates, genres, ratings and posters.
- Open official YouTube trailers when TMDB lists one.
- View Tunisia watch-provider availability when TMDB has data for the title.
- Browse weekly trending titles, top-rated movies and movie genres.
- Admin-only private catalog for media the administrator is legally authorized to distribute.
- SQLite user/language settings and catalog metadata.
- Telegram webhook hosting on Render's free Web Service plan.

## Legal and attribution notes

CINEMAX does not scrape piracy websites or provide unauthorized downloads. Only add media you own or are licensed to distribute.

This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB data and images are subject to the applicable TMDB terms. The free developer API is for non-commercial use with attribution; contact TMDB for a commercial license before using this project primarily to generate revenue.

Watch-provider availability is supplied through TMDB's JustWatch partnership. Retain the required JustWatch attribution and link provided by TMDB.

## Requirements

- Python 3.12+
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- TMDB API key from a TMDB account
- Your numeric Telegram user ID for admin access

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

## Deploy on Render Free

The `render.yaml` Blueprint is configured as a **Free Web Service** using Telegram webhooks (not long polling).

1. In Render, choose **New → Blueprint** and connect this repository.
2. Set Blueprint Path to `cinemax-bot/render.yaml`.
3. Apply the Blueprint. It creates `cinemax-telegram-bot` as a Free Web Service.
4. Add these environment variables to the service:
   - `TELEGRAM_BOT_TOKEN`: token from BotFather.
   - `TMDB_API_KEY`: TMDB API key.
   - `ADMIN_ID`: numeric Telegram user ID.
   - `WEBHOOK_SECRET`: a private random string of 32–64 characters using only letters, numbers, underscores or hyphens.
5. Save changes and deploy. Render supplies `RENDER_EXTERNAL_URL`; the app registers `/telegram/webhook` automatically.
6. Open `https://YOUR-RENDER-SERVICE.onrender.com/health`; it should return `{"status":"ok"}`.
7. Open the Telegram bot and send `/start`.

Do not create a separate Web Service manually if the Blueprint has already created it. Do not use a paid instance or add a payment card for the Free plan.

### Free-plan limitations

- Render Free Web Services may sleep after 15 minutes without inbound traffic. Telegram updates can wake the service, so the first response after sleep may be delayed.
- The free service has an ephemeral filesystem. The SQLite database and private catalog metadata can be lost on redeploy, restart, or instance replacement. Do not use this setup as the only copy of important records.
- Free instances have resource and usage limits and are not a guaranteed always-on production host.

## Tests

Run from `cinemax-bot`:

```bash
python -m compileall -q cinemax
python -m pytest -q
```

GitHub Actions runs these checks automatically for changes to this project.
