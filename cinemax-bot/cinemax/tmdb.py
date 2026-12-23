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

    async def get(self, path: str, **params):
        key = path + repr(sorted(params.items()))
        cached = self.cache.get(key)
        if cached and cached[0] > time.monotonic():
            return cached[1]

        request_params = dict(params)
        request_params["api_key"] = self.api_key
        request_params.setdefault("language", "fr-FR")
        response = await self.client.get(path, params=request_params)
        response.raise_for_status()
        data = response.json()
        self.cache[key] = (time.monotonic() + 300, data)
        return data

    async def search(self, media: str, query: str):
        if media not in {"movie", "tv"}:
            raise ValueError("Unsupported media type")
        return await self.get(
            f"/search/{media}",
            query=query,
            include_adult="false",
        )

    async def details(self, media: str, item_id: int):
        if media not in {"movie", "tv"}:
            raise ValueError("Unsupported media type")

        data = await self.get(
            f"/{media}/{item_id}",
            append_to_response="videos",
        )
        try:
            providers = await self.get(f"/{media}/{item_id}/watch/providers")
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
