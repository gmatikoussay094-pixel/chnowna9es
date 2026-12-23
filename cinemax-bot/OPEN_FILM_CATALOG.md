# CINEMAX — Open-license film catalog

The Telegram menu now includes **Films under open licences** (Arabic/French).

## How it works
- Searches the Internet Archive Advanced Search API for movie items with a declared Creative Commons / public-domain style licence URL.
- Shows the original Archive.org item page and the declared licence page. CINEMAX does not download or re-upload the film.
- Search by title, or send `*` to browse the catalogue.
- Results are deliberately restricted to records that expose an explicit family-friendly rating (`G`, `PG`, `TV-G`, `TV-PG`). Unrated records are excluded.

## Important limitations
- Internet Archive metadata and licence declarations are supplied by uploaders. A licence URL in metadata is not independent proof that the uploader owns the rights or that every component of the item is cleared.
- Check the exact licence terms and rights status before copying, rebroadcasting, monetizing, or redistributing any item. Keep attribution and other licence conditions.
- The catalogue is not an exhaustive index of every film on the internet. It is a conservative starting source, not a blanket permission to redistribute.
- The Telegram bot sends the source page link; it does not embed a player inside the Telegram chat.
- This integration does not scrape commercial streaming sites, extract hidden media URLs, bypass DRM, or download films from Telegram channels.

## Deployment
The Render blueprint has `autoDeploy: true`. A connected Render service should deploy after the GitHub commits are detected. Confirm the latest deployment is **Live** in Render and test the menu in Telegram before announcing availability.
