# CINEMAX — Telegram Movie & TV Bot

Bilingual Arabic/French Telegram discovery bot powered by TMDB. Features title search, movie/TV metadata, posters, official YouTube trailers, Tunisia watch-provider information when available, trending/top-rated discovery, and an admin-managed catalog for media the admin is authorized to distribute.

Copyright note: This bot does not scrape piracy sites or provide unauthorized downloads. Only add media you own or are licensed to distribute. TMDB data and branding are subject to TMDB terms; this project is not endorsed by TMDB.

## Setup

Requires Python 3.12+, a Telegram bot token from BotFather, a TMDB API key, and your numeric Telegram user ID.

Create a virtual environment, install requirements, copy .env.example to .env, then fill TELEGRAM_BOT_TOKEN, TMDB_API_KEY and ADMIN_ID. Run `python -m cinemax.main`.

## Commands

/start and /help open the bot; /addmovie lets an admin register an authorized video/document; /stats shows counts; /remove ID removes a catalog entry; /broadcast TEXT sends an announcement; /cancel cancels a search.

The library currently stores Telegram file references and lists authorized items. Delivery/playback is not enabled as a general public feature until licensing and access control are verified.

## Render deployment

This project includes render.yaml for a Background Worker. Because it is inside the cinemax-bot/ subdirectory of the existing repository, set Render Root Directory to `cinemax-bot` when creating the service. Add TELEGRAM_BOT_TOKEN, TMDB_API_KEY and ADMIN_ID as Render environment variables; never commit secrets. Review plan and persistent-disk support in Render before deploying. Run a single worker instance for Telegram polling.

## Tests

Run `python -m pytest -q` and `python -m compileall -q cinemax` from this directory.
