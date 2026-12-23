import hmac
import logging
import os
import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from telegram import Update

from cinemax.config import Settings
from cinemax.main import build_application, post_init, post_shutdown

log = logging.getLogger(__name__)
_SECRET_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,256}$")


@asynccontextmanager
async def lifespan(api: FastAPI):
    settings = Settings.from_env()
    webhook_secret = os.getenv("WEBHOOK_SECRET", "").strip()
    if not _SECRET_PATTERN.fullmatch(webhook_secret):
        raise RuntimeError(
            "WEBHOOK_SECRET is required and must contain 1-256 characters "
            "using only A-Z, a-z, 0-9, _ or -"
        )

    external_url = os.getenv("WEBHOOK_URL") or os.getenv("RENDER_EXTERNAL_URL")
    if not external_url:
        raise RuntimeError("RENDER_EXTERNAL_URL or WEBHOOK_URL is required")
    webhook_url = external_url.rstrip("/") + "/telegram/webhook"

    application = build_application(settings)
    api.state.telegram_application = application
    api.state.webhook_secret = webhook_secret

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
        try:
            await application.bot.delete_webhook(drop_pending_updates=False)
        except Exception:
            log.exception("Could not clear Telegram webhook during shutdown")
        if application.running:
            await application.stop()
        await post_shutdown(application)
        await application.shutdown()


api = FastAPI(title="CINEMAX Telegram Bot", lifespan=lifespan)


@api.get("/")
async def root():
    return {"service": "CINEMAX", "status": "ok"}


@api.get("/health")
async def health():
    return {"status": "ok"}


@api.post("/telegram/webhook")
async def telegram_webhook(
    request: Request,
    telegram_secret: str | None = Header(
        default=None,
        alias="X-Telegram-Bot-Api-Secret-Token",
    ),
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
