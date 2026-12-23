import html
import logging
import os
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, ReplyKeyboardMarkup, KeyboardButton, Update, WebAppInfo
from telegram.ext import ContextTypes, ConversationHandler
from cinemax.i18n import t
from cinemax.tmdb import IMAGE

log = logging.getLogger(__name__)
WAIT_MOVIE, WAIT_TV, WAIT_ADD, WAIT_OPEN, WAIT_CATALOG = range(5)


def menu(lang):
    rows = []
    mini_app_url = os.getenv("MINI_APP_URL", "").strip()
    if mini_app_url.startswith("https://"):
        rows.append([KeyboardButton("🍿 افتح CINEMAX", web_app=WebAppInfo(url=mini_app_url))])
    rows += [
        [KeyboardButton(t(lang, "search_movie")), KeyboardButton(t(lang, "search_tv"))],
        [KeyboardButton(t(lang, "trending")), KeyboardButton(t(lang, "top"))],
        [KeyboardButton(t(lang, "tunisian")), KeyboardButton(t(lang, "genres"))],
        [KeyboardButton(t(lang, "tv_genres"))],
        [KeyboardButton(t(lang, "open_films"))],
        [KeyboardButton("🎞️ مشاهدة داخل البوت")],
        [KeyboardButton(t(lang, "trailers")), KeyboardButton(t(lang, "streaming"))],
        [KeyboardButton(t(lang, "library")), KeyboardButton(t(lang, "settings"))],
        [KeyboardButton(t(lang, "about"))],
    ]
    return ReplyKeyboardMarkup(rows, resize_keyboard=True)


def lang_of(update, context):
    return context.application.bot_data["db"].language(update.effective_user.id)


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    db = context.application.bot_data["db"]
    telegram_user = update.effective_user
    db.touch_user(telegram_user.id, telegram_user.username)
    lang = db.language(telegram_user.id)
    await update.message.reply_text(
        t(lang, "welcome") + "\n\n" + t(lang, "choose"),
        reply_markup=menu(lang),
    )


async def settings(update: Update, context: ContextTypes.DEFAULT_TYPE):
    lang = lang_of(update, context)
    kb = InlineKeyboardMarkup(
        [[
            InlineKeyboardButton("العربية 🇹🇳", callback_data="lang:ar"),
            InlineKeyboardButton("Français 🇫🇷", callback_data="lang:fr"),
        ]]
    )
    await update.message.reply_text(t(lang, "language"), reply_markup=kb)


async def callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    q = update.callback_query
    await q.answer()
    db = context.application.bot_data["db"]
    lang = db.language(q.from_user.id)

    if q.data.startswith("lang:"):
        lang = q.data.split(":")[1]
        db.set_language(q.from_user.id, lang)
        await q.edit_message_text(t(lang, "saved"))
        if q.message:
            await q.message.reply_text(t(lang, "choose"), reply_markup=menu(lang))
        return

    if q.data.startswith("catalog:"):
        index = int(q.data.split(":", 1)[1])
        items = context.user_data.get("authorized_catalog_results", [])
        if 0 <= index < len(items) and q.message:
            item = items[index]
            title = html.escape(item["title"])
            synopsis = html.escape(item.get("synopsis") or "لا يوجد ملخص متاح.")
            year = html.escape(item.get("year") or "—")
            rating = html.escape(item["rating"])
            caption = f"🎬 <b>{title}</b> ({year})\n⭐ التصنيف: {rating}\n\n{synopsis[:900]}"
            buttons = InlineKeyboardMarkup([[InlineKeyboardButton("▶️ مشاهدة داخل Telegram", callback_data=f"play:{index}")]])
            poster = item.get("poster_url")
            if poster:
                await q.message.reply_photo(poster, caption=caption, parse_mode="HTML", reply_markup=buttons)
            else:
                await q.message.reply_text(caption, parse_mode="HTML", reply_markup=buttons)
        elif q.message:
            await q.message.reply_text(t(lang, "not_found"))
    elif q.data.startswith("play:"):
        index = int(q.data.split(":",  1)[1])
        items = context.user_data.get("authorized_catalog_results", [])
        if 0 <= index < len(items) and q.message:
            item = items[index]
            try:
                await q.message.reply_video(video=item["video_url"], caption="🎬 " + item["title"][:700], supports_streaming=True)
            except Exception:
                log.exception("Telegram could not fetch authorized video URL")
                await q.message.reply_text("تعذّر تشغيل الفيديو من المصدر. يلزم رابط MP4 مباشر يدعم Telegram أو رفع الملف المرخّص إلى مكتبة CINEMAX.")
        elif q.message:
            await q.message.reply_text(t(lang, "not_found"))
    elif q.data.startswith("season:"):
        _, tv_id, season_number = q.data.split(":")
        await show_season(q, context, int(tv_id), int(season_number), lang)
    elif q.data.startswith("episode:"):
        _, tv_id, season_number, episode_number = q.data.split(":")
        await show_episode(q, context, int(tv_id), int(season_number), int(episode_number), lang)
    elif q.data.startswith(("movie:", "tv:")):
        media, item_id = q.data.split(":")
        await show_details(q, context, media, int(item_id), lang)
    elif q.data.startswith("genre:"):
        await browse_callback(q, context, "genre:" + q.data.split(":", 1)[1], lang)
    elif q.data.startswith("tvgenre:"):
        await browse_callback(q, context, "tvgenre:" + q.data.split(":", 1)[1], lang)
    elif q.data.startswith("lib:"):
        item_id = int(q.data.split(":", 1)[1])
        rows = db.library()
        item = next((row for row in rows if row["id"] == item_id), None)
        if item and q.message:
            if item["media_type"] == "video":
                await q.message.reply_video(item["file_id"], caption=item["title"][:900])
            else:
                await q.message.reply_document(item["file_id"], caption=item["title"][:900])
        elif q.message:
            await q.message.reply_text(t(lang, "not_found"))


async def show_details(target, context, media, item_id, lang):
    try:
        db = context.application.bot_data["db"]
        if not db.allow_request(target.from_user.id, limit=12, window_seconds=60):
            await target.message.reply_text(
                "برشا طلبات في وقت قصير. استنى دقيقة وعاود. / Trop de requêtes, réessayez dans une minute."
            )
            return
        tmdb_language = "ar-SA" if lang == "ar" else "fr-FR"
        data = await context.application.bot_data["tmdb"].details(
            media, item_id, language=tmdb_language
        )
        title = data.get("title") or data.get("name") or "—"
        overview = data.get("overview") or t(lang, "not_found")
        genres = ", ".join(item["name"] for item in data.get("genres", [])) or "—"
        date = data.get("release_date") or data.get("first_air_date") or "—"
        rating = data.get("vote_average", "—")

        trailer = next(
            (
                video for video in data.get("videos", {}).get("results", [])
                if video.get("site") == "YouTube" and video.get("type") == "Trailer"
            ),
            None,
        )
        all_regions = data.get("watch/providers", {}).get("results", {})
        region_lines = []
        watch_link = None
        bucket_labels = (
            ("flatrate", "اشتراك"),
            ("free", "مجاني"),
            ("ads", "مجاني بإعلانات"),
            ("rent", "كراء"),
            ("buy", "شراء"),
        )
        # CINEMAX default streaming availability region: Tunisia.
        region_data = all_regions.get("TN")
        if region_data:
            groups = []
            for bucket, label in bucket_labels:
                names = list(dict.fromkeys(
                    provider.get("provider_name", "")
                    for provider in region_data.get(bucket, [])
                    if provider.get("provider_name")
                ))
                if names:
                    groups.append(f"{label}: {', '.join(names[:8])}")
            if groups:
                region_lines.append(
                    "<b>🇹🇳 تونس (TN)</b> — " + html.escape(" | ".join(groups))
                )
            watch_link = region_data.get("link")

        season_buttons = []
        if media == "tv":
            for season in data.get("seasons", []):
                season_number = season.get("season_number")
                if season_number is not None and season_number >= 0:
                    season_name = season.get("name") or f"Season {season_number}"
                    season_buttons.append([InlineKeyboardButton(
                        f"📺 {season_name[:45]}",
                        callback_data=f"season:{item_id}:{season_number}",
                    )])

        message = (
            f"🎬 <b>{html.escape(str(title))}</b>\n"
            f"📅 {html.escape(str(date[:4] if date != '—' else date))}  "
            f"⭐ {html.escape(str(rating))}/10\n"
            f"🎭 {html.escape(genres)}\n\n"
            f"{html.escape(str(overview[:1500]))}"
        )
        buttons = list(season_buttons)
        if trailer:
            buttons.append(
                [InlineKeyboardButton(
                    ("▶️ Bande-annonce officielle" if lang == "fr" else "▶️ الإعلان الرسمي"),
                    url="https://www.youtube.com/watch?v=" + trailer["key"],
                )]
            )
        if region_lines:
            message += "\n\n🌍 <b>توفر المشاهدة حسب البلدان:</b>\n" + "\n".join(region_lines)
        else:
            message += "\n\n" + t(lang, "stream_none")

        if watch_link:
            buttons.append(
                [InlineKeyboardButton(
                    ("🌍 Plateformes officielles" if lang == "fr" else "🌍 منصّات المشاهدة الرسمية"),
                    url=watch_link,
                )]
            )

        poster = data.get("poster_path")
        markup = InlineKeyboardMarkup(buttons) if buttons else None
        if poster:
            await target.message.reply_photo(
                IMAGE + poster,
                caption=message,
                parse_mode="HTML",
                reply_markup=markup,
            )
        else:
            await target.message.reply_text(
                message,
                parse_mode="HTML",
                reply_markup=markup,
            )

        # Resolve viewing sources in the exact requested priority order.
        source = await context.application.bot_data["viewing_sources"].resolve(
            item_id, str(title)
        )
        if source["kind"] == "library":
            item = source["item"]
            caption = "🎬 " + str(item["title"])[:900]
            if item.get("description"):
                caption += "\n" + str(item["description"])[:700]
            if item.get("media_type") == "document":
                await target.message.reply_document(
                    document=item["file_id"], caption=caption
                )
            else:
                await target.message.reply_video(
                    video=item["file_id"], caption=caption, supports_streaming=True
                )
        elif source["kind"] == "archive":
            item = source["item"]
            verification = source["verification"]
            buttons = InlineKeyboardMarkup([[
                InlineKeyboardButton(
                    ("▶️ Ouvrir Internet Archive" if lang == "fr" else "▶️ Internet Archive"),
                    url=item["item_url"],
                )
            ], [
                InlineKeyboardButton(
                    ("📜 Preuve du domaine public" if lang == "fr" else "📜 دليل الملكية العامة"),
                    url=verification["evidence_url"],
                )
            ]])
            await target.message.reply_text(
                "🆓 <b>متاح عبر Internet Archive</b>\n"
                + html.escape(item["title"])
                + "\nتمت مراجعته وإضافته لقائمة CINEMAX من المدير. تحقّق من شروط المصدر قبل أي إعادة توزيع.",
                parse_mode="HTML",
                reply_markup=buttons,
            )
        elif source["kind"] == "youtube":
            await target.message.reply_text(
                "📺 <b>نتيجة من قناة YouTube رسمية معتمدة</b>\n"
                + html.escape(source["title"])
                + "\n"
                + html.escape(source["channel"]),
                parse_mode="HTML",
                reply_markup=InlineKeyboardMarkup([[
                    InlineKeyboardButton(("▶️ Voir sur YouTube" if lang == "fr" else "▶️ YouTube"), url=source["url"])
                ]]),
            )
        elif watch_link or region_lines:
            provider_names = []
            if region_data:
                for bucket, _label in bucket_labels:
                    provider_names.extend(
                        provider.get("provider_name", "")
                        for provider in region_data.get(bucket, [])
                        if provider.get("provider_name")
                    )
            names = ", ".join(dict.fromkeys(provider_names)) or "JustWatch"
            await target.message.reply_text(
                ("🌍 منصّات المشاهدة في تونس: " if lang == "ar" else "🌍 Disponibilité en Tunisie : ")
                + html.escape(names)
                + ("\nالمعلومات عبر TMDB / JustWatch." if lang == "ar" else "\nDonnées via TMDB / JustWatch."),
                reply_markup=InlineKeyboardMarkup([[
                    InlineKeyboardButton(
                        "JustWatch / TMDB",
                        url=watch_link,
                    )
                ]]),
            )
        else:
            await target.message.reply_text(
                ("Aucune option de visionnage trouvée pour ce titre." if lang == "fr" else "ما لقيناش حالياً مصدر مشاهدة متاح لهذا العنوان.")
            )
    except Exception:
        log.exception("TMDB detail lookup failed")
        await target.message.reply_text(t(lang, "error"))


async def show_season(target, context, tv_id, season_number, lang):
    try:
        data = await context.application.bot_data["tmdb"].season_details(tv_id, season_number)
        episodes = data.get("episodes", [])
        buttons = []
        for episode in episodes[:30]:
            number = episode.get("episode_number")
            name = episode.get("name") or f"Episode {number}"
            if number is not None:
                buttons.append([InlineKeyboardButton(
                    f"E{number}: {name[:42]}",
                    callback_data=f"episode:{tv_id}:{season_number}:{number}",
                )])
        heading = data.get("name") or f"Season {season_number}"
        await target.message.reply_text(
            f"📺 <b>{html.escape(str(heading))}</b>\n"
            f"عدد الحلقات: {len(episodes)}",
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup(buttons) if buttons else None,
        )
    except Exception:
        log.exception("TV season lookup failed")
        await target.message.reply_text(t(lang, "error"))


async def show_episode(target, context, tv_id, season_number, episode_number, lang):
    try:
        data = await context.application.bot_data["tmdb"].season_details(tv_id, season_number)
        episode = next(
            (item for item in data.get("episodes", [])
             if item.get("episode_number") == episode_number),
            None,
        )
        if not episode:
            await target.message.reply_text(t(lang, "not_found"))
            return
        name = html.escape(str(episode.get("name") or f"Episode {episode_number}"))
        overview = html.escape(str(episode.get("overview") or t(lang, "not_found")))
        air_date = html.escape(str(episode.get("air_date") or "—"))
        runtime = episode.get("runtime")
        runtime_text = f"\n⏱️ {runtime} دقيقة" if runtime else ""
        caption = (
            f"🎞️ <b>{name}</b>\n"
            f"📅 {air_date}{runtime_text}\n\n{overview[:1200]}"
        )
        still = episode.get("still_path")
        if still:
            await target.message.reply_photo(
                IMAGE + still, caption=caption, parse_mode="HTML"
            )
        else:
            await target.message.reply_text(caption, parse_mode="HTML")
    except Exception:
        log.exception("TV episode lookup failed")
        await target.message.reply_text(t(lang, "error"))


async def begin_movie(update, context):
    await update.message.reply_text(t(lang_of(update, context), "send_title"))
    return WAIT_MOVIE


async def begin_tv(update, context):
    await update.message.reply_text(t(lang_of(update, context), "send_title"))
    return WAIT_TV


async def begin_authorized_catalog(update, context):
    await update.message.reply_text("اكتب اسم الفيلم أو المسلسل المرخّص اللي تحب تشاهده:")
    return WAIT_CATALOG


async def begin_open_films(update, context):
    await update.message.reply_text(t(lang_of(update, context), "send_open_title"))
    return WAIT_OPEN


async def open_films_search(update, context):
    lang = lang_of(update, context)
    query = (update.message.text or "").strip()
    if query == "*":
        query = ""
    if len(query) > 100:
        await update.message.reply_text(t(lang, "no_results"))
        return ConversationHandler.END
    try:
        results = await context.application.bot_data["open_catalog"].search(query, rows=8)
        if not results:
            await update.message.reply_text(t(lang, "open_none"))
            return ConversationHandler.END
        for item in results:
            title = html.escape(item["title"])
            year = html.escape(item["year"] or "—")
            rating = html.escape(item["rating"])
            item_url = html.escape(item["item_url"], quote=True)
            license_url = html.escape(item["license_url"], quote=True)
            message = (
                f"🎬 <b>{title}</b> ({year})\n"
                "📜 رخصة معلنة من رافع الملف؛ يلزم التثبت من شروطها قبل إعادة النشر.\n"
                f'<a href="{item_url}">صفحة الفيلم / المشاهدة عند المصدر</a>\n'
                f'<a href="{license_url}">تفاصيل الرخصة</a>'
            )
            await update.message.reply_text(message, parse_mode="HTML")
    except Exception:
        log.exception("Open film catalog search failed")
        await update.message.reply_text(t(lang, "error"))
    return ConversationHandler.END



async def authorized_catalog_search(update, context):
    lang = lang_of(update, context)
    query = (update.message.text or "").strip()
    if not query or len(query) > 100:
        await update.message.reply_text(t(lang, "no_results"))
        return ConversationHandler.END
    catalog = context.application.bot_data.get("authorized_catalog")
    if not catalog or not catalog.enabled:
        await update.message.reply_text("كتالوج المشاهدة المرخّص موش مربوط توّة. يلزم إعداد API رسمي من صاحب المحتوى.")
        return ConversationHandler.END
    try:
        results = await catalog.search(query)
        context.user_data["authorized_catalog_results"] = results
        if not results:
            await update.message.reply_text("ما لقيناش فيديو مباشر بتصنيف عائلي ورخصة تشغيل واضحة لهذا العنوان.")
            return ConversationHandler.END
        buttons = []
        for index, item in enumerate(results[:8]):
            label = f"{item['title'][:42]} ({item.get('year') or '—'})"
            buttons.append([InlineKeyboardButton(label, callback_data=f"catalog:{index}")])
        await update.message.reply_text("🎬 CINEMAX — اختار العمل للمشاهدة:", reply_markup=InlineKeyboardMarkup(buttons))
    except Exception:
        log.exception("Authorized catalog search failed")
        await update.message.reply_text(t(lang, "error"))
    return ConversationHandler.END


async def search_result(update, context, media):
    lang = lang_of(update, context)
    query = (update.message.text or "").strip()
    if not query or len(query) > 100:
        await update.message.reply_text(t(lang, "no_results"))
        return ConversationHandler.END

    db = context.application.bot_data["db"]
    if not db.allow_request(update.effective_user.id, limit=8, window_seconds=60):
        await update.message.reply_text(
            "برشا طلبات في وقت قصير. استنى دقيقة وعاود. / Trop de requêtes, réessayez dans une minute."
        )
        return ConversationHandler.END

    try:
        tmdb_language = "ar-SA" if lang == "ar" else "fr-FR"
        tmdb = context.application.bot_data["tmdb"]
        data = await tmdb.search(media, query, language=tmdb_language)
        results = data.get("results", [])[:8]
        if not results:
            fallback_language = "fr-FR" if lang == "ar" else "ar-SA"
            data = await tmdb.search(media, query, language=fallback_language)
            results = data.get("results", [])[:8]
        if not results:
            await update.message.reply_text(t(lang, "no_results"))
            return ConversationHandler.END

        buttons = []
        for item in results:
            title = item.get("title") or item.get("name") or "—"
            year = (
                item.get("release_date") or item.get("first_air_date") or ""
            )[:4]
            buttons.append(
                [InlineKeyboardButton(
                    f"{title[:48]} ({year})",
                    callback_data=f"{media}:{item['id']}",
                )]
            )
        await update.message.reply_text(
            "🎬 CINEMAX — " + query,
            reply_markup=InlineKeyboardMarkup(buttons),
        )
    except Exception:
        log.exception("TMDB search failed")
        await update.message.reply_text(t(lang, "error"))
    return ConversationHandler.END


async def movie_search(update, context):
    return await search_result(update, context, "movie")


async def tv_search(update, context):
    return await search_result(update, context, "tv")


async def browse_callback(q, context, category, lang):
    try:
        if category.startswith("tvgenre:"):
            media = "tv"
            data = await context.application.bot_data["tmdb"].discover_tv_genre(
                int(category.split(":", 1)[1])
            )
        else:
            media = "movie"
            data = await context.application.bot_data["tmdb"].discover(category)
        buttons = []
        for item in data.get("results", [])[:10]:
            title = item.get("title") or item.get("name") or "—"
            buttons.append(
                [InlineKeyboardButton(
                    title[:55],
                    callback_data=f"{media}:{item['id']}",
                )]
            )
        await q.message.reply_text(
            "CINEMAX",
            reply_markup=InlineKeyboardMarkup(buttons) if buttons else None,
        )
    except Exception:
        log.exception("TMDB genre browse failed")
        await q.message.reply_text(t(lang, "error"))


async def show_genres(update, context, media="movie"):
    lang = lang_of(update, context)
    try:
        data = await context.application.bot_data["tmdb"].genres(media)
        buttons = [
            [InlineKeyboardButton(
                genre["name"],
                callback_data=f"{'tvgenre' if media == 'tv' else 'genre'}:{genre['id']}",
            )]
            for genre in data.get("genres", [])[:20]
        ]
        label = t(lang, "tv_genres") if media == "tv" else t(lang, "genres")
        await update.message.reply_text(
            label,
            reply_markup=InlineKeyboardMarkup(buttons),
        )
    except Exception:
        log.exception("TMDB genres lookup failed")
        await update.message.reply_text(t(lang, "error"))


async def browse(update, context, category):
    lang = lang_of(update, context)
    try:
        data = await context.application.bot_data["tmdb"].discover(category)
        buttons = []
        for item in data.get("results", [])[:10]:
            media = item.get("media_type", "movie") if category == "trending" else "movie"
            title = item.get("title") or item.get("name") or "—"
            buttons.append(
                [InlineKeyboardButton(
                    title[:55],
                    callback_data=f"{media}:{item['id']}",
                )]
            )
        await update.message.reply_text(
            "CINEMAX",
            reply_markup=InlineKeyboardMarkup(buttons) if buttons else None,
        )
    except Exception:
        log.exception("TMDB browse failed")
        await update.message.reply_text(t(lang, "error"))


async def library(update, context):
    lang = lang_of(update, context)
    rows = context.application.bot_data["db"].library()
    if not rows:
        await update.message.reply_text(t(lang, "not_found"))
        return
    buttons = [
        [InlineKeyboardButton(row["title"][:50], callback_data=f"lib:{row['id']}")]
        for row in rows
    ]
    await update.message.reply_text(
        t(lang, "library"),
        reply_markup=InlineKeyboardMarkup(buttons),
    )
