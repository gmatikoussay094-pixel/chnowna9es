import time
import httpx

BASE = "https://api.themoviedb.org/3"
IMAGE = "https://image.tmdb.org/t/p/w500"


class TMDBClient:
    def __init__(self, api_key: str):
        self.api_key = api_key
        self.client = httpx.AsyncClient(
            base_url=BASE,
            timeout=15.0,
            limits=httpx.Limits(max_connections=20),
        )
        self.cache: dict[str, tuple[float, object]] = {}
        self.cache_ttl = 300
        self.cache_limit = 1000

    async def get(self, path: str, **params):
        request_params = dict(params)
        language = request_params.pop("language", "fr-FR")
        key = path + repr(sorted(request_params.items())) + "|lang=" + str(language)
        now = time.monotonic()
        cached = self.cache.get(key)
        if cached and cached[0] > now:
            return cached[1]
        if cached:
            self.cache.pop(key, None)

        request_params["api_key"] = self.api_key
        request_params["language"] = language
        response = await self.client.get(path, params=request_params)
        response.raise_for_status()
        data = response.json()
        if len(self.cache) >= self.cache_limit:
            expired = [cache_key for cache_key, (expires, _) in self.cache.items() if expires <= now]
            for cache_key in expired:
                self.cache.pop(cache_key, None)
            while len(self.cache) >= self.cache_limit:
                self.cache.pop(next(iter(self.cache)))
        self.cache[key] = (now + self.cache_ttl, data)
        return data

    async def search(self, media: str, query: str, language: str = "fr-FR"):
        if media not in {"movie", "tv"}:
            raise ValueError("Unsupported media type")
        return await self.get(
            f"/search/{media}",
            query=query,
            include_adult="false",
            language=language,
        )

    async def details(self, media: str, item_id: int, language: str = "fr-FR"):
        if media not in {"movie", "tv"}:
            raise ValueError("Unsupported media type")

        data = await self.get(
            f"/{media}/{item_id}",
            append_to_response="videos",
            language=language,
        )
        try:
            providers = await self.get(f"/{media}/{item_id}/watch/providers", language=language)
        except httpx.HTTPStatusError:
            providers = {"results": {}}
        data["watch/providers"] = providers
        return data

    async def genres(self, media: str = "movie"):
        if media not in {"movie", "tv"}:
            raise ValueError("Unsupported media type")
        return await self.get(f"/genre/{media}/list")

    async def season_details(self, tv_id: int, season_number: int):
        return await self.get(f"/tv/{tv_id}/season/{season_number}")

    async def discover_tv_genre(self, genre_id: int, page: int = 1):
        return await self.get(
            "/discover/tv",
            with_genres=genre_id,
            sort_by="popularity.desc",
            include_adult="false",
            page=page,
        )

    async def discover(self, category: str, page: int = 1):
        if category == "trending":
            return await self.get("/trending/all/week", page=page)
        if category == "top":
            return await self.get("/movie/top_rated", page=page)
        if category == "tunisian":
            return await self.get(
                "/discover/movie",
                with_origin_country="TN",
                sort_by="popularity.desc",
                include_adult="false",
                page=page,
            )
        if category.startswith("genre:"):
            return await self.get(
                "/discover/movie",
                with_genres=category.split(":", 1)[1],
                sort_by="popularity.desc",
                page=page,
            )
        return {"results": []}

    async def close(self):
        await self.client.aclose()
