import hmac
import logging
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from telegram import Update

from cinemax.config import Settings
from cinemax.main import build_application, post_init, post_shutdown
from cinemax.platform import PlatformStore, verify_init_data

log = logging.getLogger(__name__)
_SECRET_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,256}$")
MINIAPP_DIR = Path(__file__).resolve().parent.parent / "miniapp"


@asynccontextmanager
async def lifespan(api: FastAPI):
    settings = Settings.from_env()
    webhook_secret = os.getenv("WEBHOOK_SECRET", "").strip()
    if not _SECRET_PATTERN.fullmatch(webhook_secret):
        raise RuntimeError("WEBHOOK_SECRET is required and must contain 1-256 safe characters")
    external_url = os.getenv("WEBHOOK_URL") or os.getenv("RENDER_EXTERNAL_URL")
    if not external_url:
        raise RuntimeError("RENDER_EXTERNAL_URL or WEBHOOK_URL is required")
    webhook_url = external_url.rstrip("/") + "/telegram/webhook"

    application = build_application(settings)
    api.state.telegram_application = application
    api.state.webhook_secret = webhook_secret
    api.state.settings = settings
    api.state.platform = PlatformStore(settings.database_path)

    await application.initialize()
    await post_init(application)
    await application.start()
    await application.bot.set_webhook(
        url=webhook_url,
        secret_token=webhook_secret,
        allowed_updates=Update.ALL_TYPES,
        drop_pending_updates=False,
    )
    log.info("Telegram webhook configured for %s", external_url)
    try:
        yield
    finally:
        if application.running:
            await application.stop()
        await post_shutdown(application)
        await application.shutdown()


api = FastAPI(title="CINEMAX Telegram Streaming Platform", lifespan=lifespan)


@api.get("/")
async def root():
    return {"service": "CINEMAX", "status": "ok", "miniapp": "/miniapp"}


@api.get("/health")
async def health():
    return {"status": "ok"}


@api.get("/miniapp")
async def miniapp():
    return FileResponse(MINIAPP_DIR / "index.html")


@api.get("/miniapp/app.js")
async def miniapp_script():
    return FileResponse(MINIAPP_DIR / "app.js", media_type="application/javascript")


def authenticated_user(request: Request) -> dict:
    settings = getattr(request.app.state, "settings", None)
    init_data = request.headers.get("X-Telegram-Init-Data", "")
    if not settings or not init_data:
        raise HTTPException(status_code=401, detail="Open CINEMAX from its Telegram Mini App button.")
    try:
        user = verify_init_data(init_data, settings.telegram_token)
    except (ValueError, TypeError):
        raise HTTPException(status_code=401, detail="Telegram login expired. Close and reopen CINEMAX.")
    request.app.state.telegram_application.bot_data["db"].touch_user(user["id"], user.get("username"))
    return user


def clean_media(value: str) -> str:
    if value not in {"movie", "tv"}:
        raise HTTPException(status_code=400, detail="Invalid media type")
    return value


@api.get("/api/miniapp/me")
async def miniapp_me(request: Request):
    user = authenticated_user(request)
    store = request.app.state.platform
    return {"user": user, "vip": store.vip_status(user["id"])}


@api.get("/api/miniapp/catalog")
async def miniapp_catalog(request: Request, category: str = "trending"):
    authenticated_user(request)
    tmdb = request.app.state.telegram_application.bot_data["tmdb"]
    if category not in {"trending", "top", "tunisian", "movie", "tv"}:
        raise HTTPException(status_code=400, detail="Unknown catalog category")
    if category == "movie":
        data = await tmdb.get("/movie/popular", language="ar-SA", include_adult="false")
    elif category == "tv":
        data = await tmdb.get("/tv/popular", language="ar-SA", include_adult="false")
    else:
        data = await tmdb.discover(category)
    results = data.get("results", [])[:30]
    for item in results:
        item.setdefault("media_type", "tv" if category == "tv" else "movie")
    return {"results": results}


@api.get("/api/miniapp/search")
async def miniapp_search(request: Request, q: str):
    authenticated_user(request)
    query = q.strip()[:100]
    if len(query) < 2:
        return {"results": []}
    tmdb = request.app.state.telegram_application.bot_data["tmdb"]
    import asyncio
    movie_data, tv_data = await asyncio.gather(
        tmdb.search("movie", query, language="ar-SA"),
        tmdb.search("tv", query, language="ar-SA"),
    )
    results = []
    for item in movie_data.get("results", [])[:15]:
        item["media_type"] = "movie"
        results.append(item)
    for item in tv_data.get("results", [])[:15]:
        item["media_type"] = "tv"
        results.append(item)
    results.sort(key=lambda x: float(x.get("popularity") or 0), reverse=True)
    return {"results": results[:30]}


@api.get("/api/miniapp/details")
async def miniapp_details(request: Request, media: str, id: int):
    authenticated_user(request)
    media = clean_media(media)
    if id <= 0:
        raise HTTPException(status_code=400, detail="Invalid title ID")
    return await request.app.state.telegram_application.bot_data["tmdb"].details(media, id, language="ar-SA")


@api.get("/api/miniapp/favorites")
async def miniapp_favorites(request: Request):
    user = authenticated_user(request)
    return {"results": request.app.state.platform.favorites(user["id"])}


@api.post("/api/miniapp/favorites")
async def miniapp_toggle_favorite(request: Request):
    user = authenticated_user(request)
    payload = await request.json()
    media = clean_media(str(payload.get("media") or ""))
    item_id = int(payload.get("id") or 0)
    if item_id <= 0:
        raise HTTPException(status_code=400, detail="Invalid title ID")
    saved = request.app.state.platform.toggle_favorite(
        user["id"], media, item_id, str(payload.get("title") or "Untitled"),
        payload.get("poster_path") if isinstance(payload.get("poster_path"), str) else None)
    request.app.state.platform.track(user["id"], "favorite_add" if saved else "favorite_remove", f"{media}:{item_id}")
    return {"saved": saved}


@api.get("/api/miniapp/history")
async def miniapp_history(request: Request):
    user = authenticated_user(request)
    return {"results": request.app.state.platform.history(user["id"])}


@api.post("/api/miniapp/history")
async def miniapp_record_history(request: Request):
    user = authenticated_user(request)
    payload = await request.json()
    media = clean_media(str(payload.get("media") or ""))
    item_id = int(payload.get("id") or 0)
    if item_id <= 0:
        raise HTTPException(status_code=400, detail="Invalid title ID")
    request.app.state.platform.record_watch(user["id"], media, item_id,
        str(payload.get("title") or "Untitled"),
        payload.get("poster_path") if isinstance(payload.get("poster_path"), str) else None)
    return {"ok": True}


@api.get("/api/miniapp/reviews")
async def miniapp_reviews(request: Request, media: str, id: int):
    authenticated_user(request)
    return {"results": request.app.state.platform.reviews(clean_media(media), id)}


@api.post("/api/miniapp/reviews")
async def miniapp_save_review(request: Request):
    user = authenticated_user(request)
    payload = await request.json()
    media = clean_media(str(payload.get("media") or ""))
    item_id, rating = int(payload.get("id") or 0), int(payload.get("rating") or 0)
    if item_id <= 0 or not 1 <= rating <= 5:
        raise HTTPException(status_code=400, detail="Rating must be from 1 to 5")
    body = str(payload.get("body") or "").strip()[:500]
    request.app.state.platform.save_review(user["id"], media, item_id, rating, body)
    return {"ok": True}


@api.get("/api/miniapp/sponsors")
async def miniapp_sponsors(request: Request):
    authenticated_user(request)
    return {"results": request.app.state.platform.active_sponsors()}


@api.get("/api/miniapp/events")
async def miniapp_events(request: Request):
    authenticated_user(request)
    return {"results": request.app.state.platform.active_events()}


@api.post("/api/miniapp/track")
async def miniapp_track(request: Request):
    user = authenticated_user(request)
    payload = await request.json()
    event_type = str(payload.get("event_type") or "")
    if event_type not in {"vip_interest", "sponsor_click", "event_click", "affiliate_click", "roulette_use"}:
        raise HTTPException(status_code=400, detail="Unsupported event")
    request.app.state.platform.track(user["id"], event_type, str(payload.get("reference") or ""))
    return {"ok": True}


@api.post("/telegram/webhook")
async def telegram_webhook(
    request: Request,
    telegram_secret: str | None = Header(default=None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    expected = getattr(request.app.state, "webhook_secret", "")
    application = getattr(request.app.state, "telegram_application", None)
    if not expected or application is None:
        raise HTTPException(status_code=503, detail="Bot is starting")
    if not telegram_secret or not hmac.compare_digest(telegram_secret, expected):
        raise HTTPException(status_code=403, detail="Invalid webhook secret")
    try:
        payload = await request.json()
        if not isinstance(payload, dict):
            raise ValueError("Update payload must be a JSON object")
        update = Update.de_json(payload, application.bot)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid Telegram update") from exc
    await application.update_queue.put(update)
    return JSONResponse({"ok": True})
