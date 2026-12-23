import logging
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, ReplyKeyboardMarkup, KeyboardButton, Update
from telegram.ext import ContextTypes, ConversationHandler
from cinemax.i18n import t
from cinemax.tmdb import IMAGE

log = logging.getLogger(__name__)
WAIT_MOVIE, WAIT_TV, WAIT_ADD = range(3)

def menu(lang):
    rows = [
      [KeyboardButton(t(lang,'search_movie')), KeyboardButton(t(lang,'search_tv'))],
      [KeyboardButton(t(lang,'trending')), KeyboardButton(t(lang,'top'))],
      [KeyboardButton(t(lang,'genres')), KeyboardButton(t(lang,'trailers'))],
      [KeyboardButton(t(lang,'streaming')), KeyboardButton(t(lang,'library'))],
      [KeyboardButton(t(lang,'settings')), KeyboardButton(t(lang,'about'))],
    ]
    return ReplyKeyboardMarkup(rows, resize_keyboard=True)

def lang_of(update, context):
    return context.application.bot_data['db'].language(update.effective_user.id)

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    db = context.application.bot_data['db']; user = update.effective_user
    db.touch_user(user.id, user.username)
    lang = db.language(user.id)
    await update.message.reply_text(t(lang,'welcome')+'\n\n'+t(lang,'choose'), reply_markup=menu(lang))

async def settings(update: Update, context: ContextTypes.DEFAULT_TYPE):
    lang=lang_of(update,context)
    kb=InlineKeyboardMarkup([[InlineKeyboardButton('العربية 🇹🇳',callback_data='lang:ar'),InlineKeyboardButton('Français 🇫🇷',callback_data='lang:fr')]])
    await update.message.reply_text(t(lang,'language'),reply_markup=kb)

async def callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    q=update.callback_query; await q.answer()
    db=context.application.bot_data['db']; lang=db.language(q.from_user.id)
    if q.data.startswith('lang:'):
        lang=q.data.split(':')[1]; db.set_language(q.from_user.id,lang)
        await q.edit_message_text(t(lang,'saved'))
        return
    if q.data.startswith(('movie:','tv:')):
        media,item_id=q.data.split(':'); await show_details(q,context,media,int(item_id),lang)
    elif q.data.startswith('genre:'):
        await browse_callback(q,context,'genre:'+q.data.split(':',1)[1],lang)
    elif q.data.startswith('lib:'):
        item_id=int(q.data.split(':',1)[1]); rows=context.application.bot_data['db'].library()
        item=next((r for r in rows if r['id']==item_id),None)
        if item:
            if item['media_type']=='video': await q.message.reply_video(item['file_id'],caption=item['title'][:900])
            else: await q.message.reply_document(item['file_id'],caption=item['title'][:900])
        else: await q.message.reply_text(t(lang,'not_found'))

async def show_details(target, context, media, item_id, lang):
    try:
        data=await context.application.bot_data['tmdb'].details(media,item_id)
        title=data.get('title') or data.get('name') or '—'
        overview=data.get('overview') or t(lang,'not_found')
        genres=', '.join(x['name'] for x in data.get('genres',[])) or '—'
        date=data.get('release_date') or data.get('first_air_date') or '—'
        rating=data.get('vote_average','—')
        trailer=next((v for v in data.get('videos',{}).get('results',[]) if v.get('site')=='YouTube' and v.get('type')=='Trailer'),None)
        providers=data.get('watch/providers',{}).get('results',{}).get('TN',{})
        stream=[]
        for bucket in ('flatrate','rent','buy'):
            stream.extend(p.get('provider_name','') for p in providers.get(bucket,[]))
        text=f"🎬 <b>{title}</b>\n📅 {date[:4] if date!='—' else date}  ⭐ {rating}/10\n🎭 {genres}\n\n{overview[:1800]}"
        buttons=[]
        if trailer: buttons.append([InlineKeyboardButton('▶️ Trailer',url='https://www.youtube.com/watch?v='+trailer['key'])])
        if stream: buttons.append([InlineKeyboardButton('🌍 '+', '.join(dict.fromkeys(stream))[:60],url=providers.get('link','https://www.themoviedb.org/'))])
        else: text+='\n\n'+t(lang,'stream_none')
        poster=data.get('poster_path'); markup=InlineKeyboardMarkup(buttons) if buttons else None
        if poster:
            await target.message.reply_photo(IMAGE+poster,caption=text,parse_mode='HTML',reply_markup=markup)
        else: await target.message.reply_text(text,parse_mode='HTML',reply_markup=markup)
    except Exception:
        log.exception('TMDB detail lookup failed'); await target.message.reply_text(t(lang,'error'))

async def begin_movie(update,context):
    await update.message.reply_text(t(lang_of(update,context),'send_title')); return WAIT_MOVIE
async def begin_tv(update,context):
    await update.message.reply_text(t(lang_of(update,context),'send_title')); return WAIT_TV
async def search_result(update,context,media):
    lang=lang_of(update,context); query=(update.message.text or '').strip()
    if not query or len(query)>100:
        await update.message.reply_text(t(lang,'no_results')); return ConversationHandler.END
    try:
        data=await context.application.bot_data['tmdb'].search(media,query)
        results=data.get('results',[])[:8]
        if not results: await update.message.reply_text(t(lang,'no_results')); return ConversationHandler.END
        buttons=[]
        for item in results:
            title=item.get('title') or item.get('name') or '—'; year=(item.get('release_date') or item.get('first_air_date') or '')[:4]
            buttons.append([InlineKeyboardButton(f"{title[:48]} ({year})",callback_data=f"{media}:{item['id']}")])
        await update.message.reply_text('🎬 CINEMAX — '+query,reply_markup=InlineKeyboardMarkup(buttons))
    except Exception:
        log.exception('TMDB search failed'); await update.message.reply_text(t(lang,'error'))
    return ConversationHandler.END
async def movie_search(update,context): return await search_result(update,context,'movie')
async def tv_search(update,context): return await search_result(update,context,'tv')

async def browse_callback(q,context,category,lang):
    try:
        data=await context.application.bot_data['tmdb'].discover(category)
        buttons=[]
        for item in data.get('results',[])[:10]:
            title=item.get('title') or item.get('name') or '—'
            buttons.append([InlineKeyboardButton(title[:55],callback_data=f"movie:{item['id']}")])
        await q.message.reply_text('CINEMAX',reply_markup=InlineKeyboardMarkup(buttons) if buttons else None)
    except Exception: await q.message.reply_text(t(lang,'error'))

async def show_genres(update,context):
    lang=lang_of(update,context)
    try:
        data=await context.application.bot_data['tmdb'].genres()
        buttons=[[InlineKeyboardButton(g['name'],callback_data=f"genre:{g['id']}")] for g in data.get('genres',[])[:20]]
        await update.message.reply_text(t(lang,'genres'),reply_markup=InlineKeyboardMarkup(buttons))
    except Exception: await update.message.reply_text(t(lang,'error'))

async def browse(update,context,category):
    lang=lang_of(update,context)
    try:
        data=await context.application.bot_data['tmdb'].discover(category)
        buttons=[]
        for item in data.get('results',[])[:10]:
            media=item.get('media_type','movie') if category=='trending' else 'movie'
            title=item.get('title') or item.get('name') or '—'
            buttons.append([InlineKeyboardButton(title[:55],callback_data=f"{media}:{item['id']}")])
        await update.message.reply_text('CINEMAX',reply_markup=InlineKeyboardMarkup(buttons) if buttons else None)
    except Exception: await update.message.reply_text(t(lang,'error'))

async def library(update,context):
    lang=lang_of(update,context); rows=context.application.bot_data['db'].library()
    if not rows: await update.message.reply_text(t(lang,'not_found')); return
    buttons=[[InlineKeyboardButton(r['title'][:50],callback_data=f"lib:{r['id']}")] for r in rows]
    await update.message.reply_text(t(lang,'library'),reply_markup=InlineKeyboardMarkup(buttons))
