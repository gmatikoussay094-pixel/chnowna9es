import logging
import re
from urllib.parse import urlparse

from telegram import Update
from telegram.ext import ContextTypes

from cinemax.i18n import t

log = logging.getLogger(__name__)
MAX_PLAYABLE_BYTES = 50 * 1024 * 1024


def is_admin(update: Update, context: ContextTypes.DEFAULT_TYPE) -> bool:
    return bool(
        update.effective_user
        and update.effective_user.id in context.application.bot_data["settings"].admin_ids
    )


async def add_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        await update.message.reply_text(t(context.application.bot_data["db"].language(update.effective_user.id), "admin_only"))
        return
    if not context.args or not context.args[0].isdigit():
        await update.message.reply_text(
            "استعمال: /addmovie TMDB_ID ثم ابعث الفيديو للبوت.\n"
            "Usage: /addmovie TMDB_ID, puis envoyez la vidéo."
        )
        return
    context.user_data["pending_tmdb_id"] = int(context.args[0])
    await update.message.reply_text(
        f"ابعث الآن الفيديو المرتبط بـ TMDB ID {context.user_data['pending_tmdb_id']}. "
        "تنجم تزيد العنوان والوصف في Caption بصيغة TITLE | DESCRIPTION.\n"
        "Envoyez maintenant la vidéo. Caption facultative : TITRE | DESCRIPTION."
    )


async def add_file(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context) or not update.message:
        return
    media = update.message.video or update.message.document
    if not media:
        return
    mime_type = getattr(media, "mime_type", None)
    if update.message.document and not (mime_type or "").startswith("video/"):
        await update.message.reply_text("ابعث ملف فيديو فقط. / Envoyez un fichier vidéo.")
        return
    if getattr(media, "file_size", 0) and media.file_size > MAX_PLAYABLE_BYTES:
        await update.message.reply_text(
            "الفيديو أكبر من 50 MB. Telegram Bot API قد لا يقبله للإرسال كفيديو. "
            "ما حمّلنا حتى ملف على الخادم؛ استعمل ملفاً أصغر أو مكتبة تخزين Telegram مناسبة."
        )
        return

    parts = (update.message.caption or "").split("|", 1)
    pending_title = context.user_data.pop("pending_tmdb_title", "Untitled")
    pending_description = context.user_data.pop("pending_tmdb_description", "")
    title = parts[0].strip()[:160] if parts and parts[0].strip() else pending_title
    description = parts[1].strip()[:1000] if len(parts) > 1 else pending_description
    tmdb_id = context.user_data.pop("pending_tmdb_id", None)
    try:
        context.application.bot_data["db"].add_library(
            title,
            description,
            media.file_id,
            "video" if update.message.video else "document",
            update.effective_user.id,
            tmdb_id=tmdb_id,
        )
        lang = context.application.bot_data["db"].language(update.effective_user.id)
        await update.message.reply_text(
            t(lang, "added") + (f" (TMDB ID: {tmdb_id})" if tmdb_id else "")
        )
    except Exception:
        log.exception("Could not add private catalog media")
        await update.message.reply_text(
            "تعذّرت الإضافة. يمكن الملف موجود من قبل أو قاعدة البيانات فيها مشكل."
        )


async def stats(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    data = context.application.bot_data["db"].stats()
    lang = context.application.bot_data["db"].language(update.effective_user.id)
    await update.message.reply_text(t(lang, "stats", **data))


async def remove(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    if not context.args or not context.args[0].isdigit():
        await update.message.reply_text("Usage: /remove ID")
        return
    ok = context.application.bot_data["db"].remove_library(int(context.args[0]))
    lang = context.application.bot_data["db"].language(update.effective_user.id)
    await update.message.reply_text(t(lang, "removed") if ok else t(lang, "not_found"))


async def channel_add(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    channel_id = context.args[0].strip() if context.args else ""
    if not re.fullmatch(r"UC[A-Za-z0-9_-]{22}", channel_id):
        await update.message.reply_text("استعمال: /channel_add UCxxxxxxxx. يلزم Channel ID رسمي يبدأ بـ UC.")
        return
    context.application.bot_data["db"].add_official_youtube_channel(
        channel_id, update.effective_user.id
    )
    await update.message.reply_text(f"تمت إضافة القناة الرسمية: {channel_id}")


async def channel_remove(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    channel_id = context.args[0].strip() if context.args else ""
    if not channel_id:
        await update.message.reply_text("Usage: /channel_remove UCxxxxxxxx")
        return
    removed = context.application.bot_data["db"].remove_official_youtube_channel(channel_id)
    await update.message.reply_text("تم حذف القناة." if removed else "القناة غير موجودة.")


async def channels(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    ids = context.application.bot_data["db"].official_youtube_channels()
    await update.message.reply_text(
        "القنوات الرسمية المعتمدة:\n" + ("\n".join(ids) if ids else "لا توجد قنوات مضافة.")
    )


async def archive_verify(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    raw = " ".join(context.args)
    parts = [part.strip() for part in raw.split("|", 2)]
    if len(parts) != 3 or not all(parts):
        await update.message.reply_text(
            "Usage: /archive_verify IDENTIFIER | TITLE | HTTPS_EVIDENCE_URL\n"
            "أضف فقط عملاً تحققت يدوياً من كونه Public Domain، مع رابط دليل موثوق."
        )
        return
    identifier, title, evidence_url = parts
    parsed = urlparse(evidence_url)
    if parsed.scheme != "https" or not parsed.netloc:
        await update.message.reply_text("رابط الدليل لازم يكون HTTPS.")
        return
    context.application.bot_data["db"].verify_archive_item(
        identifier, title, evidence_url, update.effective_user.id
    )
    await update.message.reply_text(
        f"تم تسجيل {identifier} كعمل راجعه المدير. هذا إجراء إداري وليس تحققاً آلياً من الملكية."
    )


async def archive_unverify(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    identifier = context.args[0].strip() if context.args else ""
    if not identifier:
        await update.message.reply_text("Usage: /archive_unverify IDENTIFIER")
        return
    removed = context.application.bot_data["db"].unverify_archive_item(identifier)
    await update.message.reply_text("تم إلغاء الاعتماد." if removed else "المعرّف غير موجود.")


async def broadcast(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    message = " ".join(context.args).strip()
    if not message:
        await update.message.reply_text("Usage: /broadcast message")
        return
    sent = 0
    for user_id in context.application.bot_data["db"].user_ids():
        try:
            await context.bot.send_message(user_id, message)
            sent += 1
        except Exception:
            log.exception("Broadcast failed for user %s", user_id)
    await update.message.reply_text(f"Announcement sent to {sent} users.")



def _https(value: str) -> bool:
    parsed = urlparse(value.strip())
    return parsed.scheme == "https" and bool(parsed.netloc)


async def sponsor_add(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    parts = [p.strip() for p in " ".join(context.args).split("|", 3)]
    if len(parts) != 4 or not parts[0] or not parts[3] or not _https(parts[3]):
        await update.message.reply_text(
            "Usage: /sponsor_add TITLE | DESCRIPTION | IMAGE_HTTPS_URL_OR_- | TARGET_HTTPS_URL"
        )
        return
    image_url = None if parts[2] == "-" else parts[2]
    if image_url and not _https(image_url):
        await update.message.reply_text("Image URL must use HTTPS.")
        return
    context.application.bot_data["platform"].add_sponsor(parts[0], parts[1], image_url, parts[3])
    await update.message.reply_text("تمت إضافة الشريك. سيظهر في Mini App كإعلان معلّم بوضوح.")


async def sponsor_remove(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    if not context.args or not context.args[0].isdigit():
        await update.message.reply_text("Usage: /sponsor_remove ID")
        return
    ok = context.application.bot_data["platform"].remove_sponsor(int(context.args[0]))
    await update.message.reply_text("تم إيقاف الإعلان." if ok else "المعرّف غير موجود.")


async def event_add(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    parts = [p.strip() for p in " ".join(context.args).split("|", 3)]
    if len(parts) != 4 or not parts[0] or not parts[3] or not _https(parts[3]):
        await update.message.reply_text(
            "Usage: /event_add TITLE | VENUE | DATE_OR_TIME | OFFICIAL_TICKET_HTTPS_URL"
        )
        return
    context.application.bot_data["platform"].add_event(parts[0], parts[1], parts[2], parts[3])
    await update.message.reply_text("تمت إضافة الفعالية ورابط التذاكر الرسمي.")


async def event_remove(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    if not context.args or not context.args[0].isdigit():
        await update.message.reply_text("Usage: /event_remove ID")
        return
    ok = context.application.bot_data["platform"].remove_event(int(context.args[0]))
    await update.message.reply_text("تم إيقاف الفعالية." if ok else "المعرّف غير موجود.")


async def vip_grant(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not is_admin(update, context):
        return
    if len(context.args) != 2 or not context.args[0].isdigit() or not context.args[1].isdigit():
        await update.message.reply_text("Usage: /vip_grant TELEGRAM_USER_ID DAYS")
        return
    from datetime import datetime, timedelta, timezone
    user_id, days = int(context.args[0]), int(context.args[1])
    if user_id <= 0 or not 1 <= days <= 365:
        await update.message.reply_text("User ID must be positive and days must be 1-365.")
        return
    expiry = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()
    context.application.bot_data["platform"].grant_vip(user_id, expiry)
    await update.message.reply_text(f"VIP enabled for user {user_id} for {days} days. Configure billing separately before selling memberships.")
