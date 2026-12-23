import logging
from dotenv import load_dotenv
from telegram import Update
from telegram.ext import Application, CommandHandler, MessageHandler, CallbackQueryHandler, ConversationHandler, ContextTypes, filters
from cinemax.config import Settings
from cinemax.db import Database
from cinemax.tmdb import TMDBClient
from cinemax.i18n import t
from cinemax.handlers import user, admin

async def cancel(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text('Cancelled.'); return ConversationHandler.END

async def text_router(update: Update, context: ContextTypes.DEFAULT_TYPE):
    lang=context.application.bot_data['db'].language(update.effective_user.id); text=update.message.text
    mapping={t(lang,'trending'):'trending',t(lang,'top'):'top'}
    if text in mapping: return await user.browse(update,context,mapping[text])
    if text==t(lang,'settings'): return await user.settings(update,context)
    if text==t(lang,'library'): return await user.library(update,context)
    if text==t(lang,'about'): return await update.message.reply_text(t(lang,'about_text'))
    if text==t(lang,'streaming'): return await update.message.reply_text(t(lang,'stream_none'))
    if text==t(lang,'genres'): return await user.show_genres(update,context)
    if text==t(lang,'trailers'):
        return await update.message.reply_text('Use search to explore titles; official trailers appear on each title page.')
    if text==t(lang,'search_movie'): return await user.begin_movie(update,context)
    if text==t(lang,'search_tv'): return await user.begin_tv(update,context)

async def post_init(app: Application):
    await app.bot.set_my_commands([('start','Open CINEMAX'),('help','Help'),('addmovie','Admin: add authorized file'),('stats','Admin: statistics'),('remove','Admin: remove library item'),('broadcast','Admin: announcement')])

async def help_cmd(update,context):
    lang=context.application.bot_data['db'].language(update.effective_user.id)
    await update.message.reply_text(t(lang,'choose'))

def build_application(settings: Settings):
    app=Application.builder().token(settings.telegram_token).post_init(post_init).build()
    app.bot_data['settings']=settings; app.bot_data['db']=Database(settings.database_path); app.bot_data['tmdb']=TMDBClient(settings.tmdb_api_key)
    conv=ConversationHandler(
      entry_points=[MessageHandler(filters.TEXT & filters.Regex(r'^(🎬 Chercher un film|🎬 البحث عن أفلام)$'),user.begin_movie),MessageHandler(filters.TEXT & filters.Regex(r'^(📺 Chercher une série|📺 البحث عن مسلسلات)$'),user.begin_tv)],
      states={user.WAIT_MOVIE:[MessageHandler(filters.TEXT & ~filters.COMMAND,user.movie_search)],user.WAIT_TV:[MessageHandler(filters.TEXT & ~filters.COMMAND,user.tv_search)]},
      fallbacks=[CommandHandler('cancel',cancel)],allow_reentry=True)
    app.add_handler(CommandHandler('start',user.start)); app.add_handler(CommandHandler('help',help_cmd)); app.add_handler(conv)
    app.add_handler(CommandHandler('addmovie',admin.add_start)); app.add_handler(CommandHandler('stats',admin.stats)); app.add_handler(CommandHandler('remove',admin.remove)); app.add_handler(CommandHandler('broadcast',admin.broadcast))
    app.add_handler(MessageHandler(filters.VIDEO | filters.Document.ALL,admin.add_file))
    app.add_handler(CallbackQueryHandler(user.callback,pattern=r'^(lang:|movie:|tv:|genre:|lib:)'))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND,text_router))
    return app

def main():
    load_dotenv(); settings=Settings.from_env()
    logging.basicConfig(level=getattr(logging,settings.log_level.upper(),logging.INFO),format='%(asctime)s %(levelname)s %(name)s %(message)s')
    logging.getLogger('httpx').setLevel(logging.WARNING)
    app=build_application(settings); app.run_polling(drop_pending_updates=True,allowed_updates=Update.ALL_TYPES)

if __name__=='__main__': main()
