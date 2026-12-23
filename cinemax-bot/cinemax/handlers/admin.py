from telegram import Update
from telegram.ext import ContextTypes
from cinemax.i18n import t

async def add_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.effective_user.id not in context.application.bot_data['settings'].admin_ids:
        await update.message.reply_text(t(context.application.bot_data['db'].language(update.effective_user.id),'admin_only')); return
    await update.message.reply_text('Send a video/document with caption: TITLE | optional description')

async def add_file(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.effective_user.id not in context.application.bot_data['settings'].admin_ids: return
    media=update.message.video or update.message.document
    if not media: return
    parts=(update.message.caption or '').split('|',1)
    title=parts[0].strip()[:160] if parts[0].strip() else 'Untitled'
    desc=parts[1].strip()[:1000] if len(parts)>1 else ''
    try:
        context.application.bot_data['db'].add_library(title,desc,media.file_id,'video' if update.message.video else 'document',update.effective_user.id)
        lang=context.application.bot_data['db'].language(update.effective_user.id)
        await update.message.reply_text(t(lang,'added'))
    except Exception: await update.message.reply_text('Could not add this item (it may already exist).')

async def stats(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.effective_user.id not in context.application.bot_data['settings'].admin_ids: return
    d=context.application.bot_data['db'].stats(); lang=context.application.bot_data['db'].language(update.effective_user.id)
    await update.message.reply_text(t(lang,'stats',**d))

async def remove(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.effective_user.id not in context.application.bot_data['settings'].admin_ids: return
    if not context.args or not context.args[0].isdigit():
        await update.message.reply_text('Usage: /remove ID'); return
    ok=context.application.bot_data['db'].remove_library(int(context.args[0]))
    lang=context.application.bot_data['db'].language(update.effective_user.id)
    await update.message.reply_text(t(lang,'removed') if ok else t(lang,'not_found'))

async def broadcast(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if update.effective_user.id not in context.application.bot_data['settings'].admin_ids: return
    message=' '.join(context.args).strip()
    if not message: await update.message.reply_text('Usage: /broadcast message'); return
    sent=0
    for uid in context.application.bot_data['db'].user_ids():
        try: await context.bot.send_message(uid,message); sent+=1
        except Exception: pass
    await update.message.reply_text(f'Announcement sent to {sent} users.')
