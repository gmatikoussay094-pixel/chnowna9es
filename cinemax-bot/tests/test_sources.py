from cinemax.sources import ViewingSources


class FakeDB:
    def __init__(self, local=None, archive=None, channels=None):
        self.local = local
        self.archive = archive or []
        self.channels = channels or []

    def find_library_by_tmdb_id(self, tmdb_id):
        return self.local

    def verified_archive_items(self):
        return self.archive

    def official_youtube_channels(self):
        return self.channels


class FakeArchive:
    async def search(self, title, rows=8):
        return [{"identifier": "approved-film", "title": title, "item_url": "https://archive.org/details/approved-film"}]


def test_private_library_has_highest_priority():
    import asyncio
    db = FakeDB(local={"id": 7, "file_id": "telegram-file"})
    service = ViewingSources(db, FakeArchive())
    result = asyncio.run(service.resolve(123, "Film"))
    assert result["kind"] == "library"
    assert result["item"]["file_id"] == "telegram-file"


def test_archive_requires_admin_verified_allowlist():
    import asyncio
    db = FakeDB(archive=[{"identifier": "approved-film", "title": "Film"}])
    service = ViewingSources(db, FakeArchive())
    result = asyncio.run(service.resolve(123, "Film"))
    assert result["kind"] == "archive"
    assert result["verification"]["identifier"] == "approved-film"


def test_unverified_archive_result_is_not_used():
    import asyncio
    db = FakeDB()
    service = ViewingSources(db, FakeArchive())
    result = asyncio.run(service.resolve(123, "Film"))
    assert result["kind"] == "none"
