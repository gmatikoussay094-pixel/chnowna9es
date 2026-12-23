"""Directory of open-film discovery projects used by CINEMAX.

These are discovery/source links, not blanket grants to redistribute their
catalogs. Every title must retain its own verified license and attribution.
"""
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.ext import ContextTypes

OPEN_SOURCES = [
    {
        "name": "Movies Deluxe",
        "url": "https://mdlx.org/",
        "repo": "https://github.com/select/movies-deluxe",
        "note": "Archive.org / YouTube discovery; verify each title and source license.",
    },
    {
        "name": "FreeReel",
        "url": "https://free-stream-xeen.vercel.app/",
        "repo": "https://github.com/noknows08/free-stream",
        "note": "Curated classic films; verify the exact item license before reuse.",
    },
    {
        "name": "Archive Movie Browser",
        "url": "https://orphanedfilms.com/",
        "repo": "https://github.com/amponce/archive-movie-browser",
        "note": "Internet Archive discovery; 'orphaned' does not automatically mean public domain.",
    },
    {
        "name": "MovieTube",
        "url": "https://github.com/chriskwann/movietube",
        "repo": "https://github.com/chriskwann/movietube",
        "note": "Internet Archive feature-film catalog; require explicit PD/CC license evidence.",
    },
    {
        "name": "Framehaven Open Cinema",
        "url": "https://github.com/MadanChaollaPark/framehaven-open-cinema",
        "repo": "https://github.com/MadanChaollaPark/framehaven-open-cinema",
        "note": "Blender Open Movies with title-level Creative Commons attribution.",
    },
    {
        "name": "DemoVideos",
        "url": "https://github.com/andreasbotsikas/DemoVideos",
        "repo": "https://github.com/andreasbotsikas/DemoVideos",
        "note": "Demo/open-film collection; check the license of each individual video.",
    },
]


async def show_sources(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Show all six discovery sources without implying redistribution rights."""
    rows = [
        [InlineKeyboardButton(f"🎬 {source['name']}", url=source["url"])]
        for source in OPEN_SOURCES
    ]
    rows.append([
        InlineKeyboardButton("📦 GitHub: CINEMAX sources", url="https://github.com/gmatikoussay094-pixel/chnowna9es")
    ])
    message = (
        "📚 <b>مكتبات ومصادر الأفلام المفتوحة</b>\n\n"
        "هاذم 6 مصادر مربوطين بدليل CINEMAX. اضغط على اسم المصدر باش تكتشف مكتبته.\n\n"
        "⚠️ مهم: وجود فيلم في مصدر مجاني أو في Internet Archive ما يثبتش وحده حق إعادة بثّه. "
        "قبل تشغيل أي فيديو داخل CINEMAX، يلزم التثبت من رخصة الفيلم نفسه، شروطها، ونسبة صاحب العمل."
    )
    if update.message:
        await update.message.reply_text(
            message,
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup(rows),
            disable_web_page_preview=True,
        )
