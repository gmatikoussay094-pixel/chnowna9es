import logging

from dotenv import load_dotenv
from telegram import BotCommand, Update
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ConversationHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

from cinemax.config import Settings
from cinemax.db import Database
from cinemax.open_catalog import OpenFilmCatalog
from cinemax.open_sources import show_sources
from cinemax.sources import ViewingSources
from cinemax.catalog import AuthorizedCatalog
from cinemax.handlers import admin, user
from cinemax.i18n import t
from cinemax.tmdb import TMDBClient
from cinemax.platform import PlatformStore

log = logging.getLogger(__name__)


async def cancel(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.message:
        await update.message.reply_text("Cancelled.")
    return ConversationHandler.END


async def text_router(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not update.message or not update.message.text:
        return
    lang = context.application.bot_data["db"].language(update.effective_user.id)
    message_text = update.message.text
    if message_text == "🎞️ مشاهدة داخل البوت":
        return await user.begin_authorized_catalog(update, context)
    mapping = {
        t(lang, "trending"): "trending",
        t(lang, "top"): "top",
        t(lang, "tunisian"): "tunisian",
    }
    if message_text in mapping:
        return await user.browse(update, context, mapping[message_text])
    if message_text == t(lang, "settings"):
        return await user.settings(update, context)
    if message_text == t(lang, "library"):
        return await user.library(update, context)
    if message_text == t(lang, "about"):
        return await update.message.reply_text(t(lang, "about_text"))
    if message_text == t(lang, "streaming"):
        return await update.message.reply_text(t(lang, "stream_none"))
    if message_text == t(lang, "genres"):
        return await user.show_genres(update, context, "movie")
    if message_text == t(lang, "tv_genres"):
        return await user.show_genres(update, context, "tv")
    if message_text == t(lang, "trailers"):
        return await update.message.reply_text(
            "Search for a title; its official trailer appears on the title page."
        )
    if message_text == t(lang, "search_movie"):
        return await user.begin_movie(update, context)
    if message_text == t(lang, "search_tv"):
        return await user.begin_tv(update, context)

    # Free-text title search: if the user simply types a title, search movies.
    return await user.movie_search(update, context)


async def post_init(app: Application):
    me = await app.bot.get_me()
    log.info("Telegram bot authenticated as @%s (id=%s)", me.username, me.id)

    commands = [
        BotCommand("start", "Open CINEMAX"),
        BotCommand("help", "Help"),
        BotCommand("addmovie", "Admin: add authorized file"),
        BotCommand("stats", "Admin: statistics"),
        BotCommand("remove", "Admin: remove library item"),
        BotCommand("broadcast", "Admin: announcement"),
        BotCommand("sources", "Open-film source directory"),
        BotCommand("channel_add", "Admin: approve YouTube channel"),
        BotCommand("channel_remove", "Admin: remove YouTube channel"),
        BotCommand("channels", "Admin: list approved channels"),
        BotCommand("archive_verify", "Admin: verify public-domain item"),
        BotCommand("archive_unverify", "Admin: remove verified item"),
        BotCommand("sponsor_add", "Admin: add a sponsored partner"),
        BotCommand("sponsor_remove", "Admin: disable a sponsor"),
        BotCommand("event_add", "Admin: add a cinema event"),
        BotCommand("event_remove", "Admin: disable a cinema event"),
        BotCommand("vip_grant", "Admin: grant a VIP membership"),
    ]
    try:
        await app.bot.set_my_commands(commands)
        log.info("Telegram command menu configured")
    except Exception:
        log.exception("Could not configure Telegram command menu; continuing")


async def post_shutdown(app: Application):
    tmdb = app.bot_data.get("tmdb")
    if tmdb:
        await tmdb.close()


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    lang = context.application.bot_data["db"].language(update.effective_user.id)
    await update.message.reply_text(t(lang, "choose"))


async def error_handler(update: object, context: ContextTypes.DEFAULT_TYPE):
    log.error("Unhandled Telegram update error", exc_info=context.error)


def build_application(settings: Settings):
    app = (
        Application.builder()
        .token(settings.telegram_token)
        .post_init(post_init)
        .post_shutdown(post_shutdown)
        .build()
    )
    app.bot_data["settings"] = settings
    app.bot_data["db"] = Database(settings.database_path)
    app.bot_data["platform"] = PlatformStore(settings.database_path)
    app.bot_data["tmdb"] = TMDBClient(settings.tmdb_api_key)
    app.bot_data["open_catalog"] = OpenFilmCatalog()
    app.bot_data["authorized_catalog"] = AuthorizedCatalog()
    app.bot_data["viewing_sources"] = ViewingSources(
        app.bot_data["db"],
        app.bot_data["open_catalog"],
        settings.youtube_api_key,
    )

    conv = ConversationHandler(
        entry_points=[
            MessageHandler(
                filters.TEXT
                & filters.Regex(r"^(🎬 Chercher un film|🎬 البحث عن أفلام)$"),
                user.begin_movie,
            ),
            MessageHandler(
                filters.TEXT
                & filters.Regex(r"^(📺 Chercher une série|📺 البحث عن مسلسلات)$"),
                user.begin_tv,
            ),
            MessageHandler(
                filters.TEXT
                & filters.Regex(r"^(🆓 Films sous licences ouvertes|🆓 أفلام بتراخيص مفتوحة)$"),
                user.begin_open_films,
            ),
            MessageHandler(
                filters.TEXT & filters.Regex(r"^🎞️ مشاهدة داخل البوت$"),
                user.begin_authorized_catalog,
            ),
        ],
        states={
            user.WAIT_MOVIE: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, user.movie_search)
            ],
            user.WAIT_TV: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, user.tv_search)
            ],
            user.WAIT_OPEN: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, user.open_films_search)
            ],
            user.WAIT_CATALOG: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, user.authorized_catalog_search)
            ],
        },
        fallbacks=[CommandHandler("cancel", cancel)],
        allow_reentry=True,
    )

    app.add_handler(CommandHandler("start", user.start))
    app.add_handler(CommandHandler("help", help_cmd))
    app.add_handler(CommandHandler("sources", show_sources))
    app.add_handler(conv)
    app.add_handler(CommandHandler("addmovie", admin.add_start))
    app.add_handler(CommandHandler("stats", admin.stats))
    app.add_handler(CommandHandler("remove", admin.remove))
    app.add_handler(CommandHandler("broadcast", admin.broadcast))
    app.add_handler(CommandHandler("channel_add", admin.channel_add))
    app.add_handler(CommandHandler("channel_remove", admin.channel_remove))
    app.add_handler(CommandHandler("channels", admin.channels))
    app.add_handler(CommandHandler("archive_verify", admin.archive_verify))
    app.add_handler(CommandHandler("archive_unverify", admin.archive_unverify))
    app.add_handler(CommandHandler("sponsor_add", admin.sponsor_add))
    app.add_handler(CommandHandler("sponsor_remove", admin.sponsor_remove))
    app.add_handler(CommandHandler("event_add", admin.event_add))
    app.add_handler(CommandHandler("event_remove", admin.event_remove))
    app.add_handler(CommandHandler("vip_grant", admin.vip_grant))
    app.add_handler(MessageHandler(filters.VIDEO | filters.Document.ALL, admin.add_file))
    app.add_handler(
        CallbackQueryHandler(
            user.callback,
            pattern=r"^(lang:|movie:|tv:|genre:|tvgenre:|season:|episode:|lib:|catalog:|play:)",
        )
    )
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, text_router))
    app.add_error_handler(error_handler)
    return app


def main():
    load_dotenv()
    settings = Settings.from_env()
    logging.basicConfig(
        level=getattr(logging, settings.log_level.upper(), logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    logging.getLogger("httpx").setLevel(logging.WARNING)
    app = build_application(settings)
    app.run_polling(drop_pending_updates=False, allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
