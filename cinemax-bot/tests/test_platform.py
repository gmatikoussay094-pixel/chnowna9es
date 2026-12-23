import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

import pytest

from cinemax.platform import PlatformStore, verify_init_data


def signed_init_data(token="123:bot-token"):
    values = {
        "auth_date": str(int(time.time())),
        "query_id": "AAE-test",
        "user": json.dumps({"id": 12345, "first_name": "Test", "username": "tester"}, separators=(",", ":")),
    }
    check = "\n".join(f"{k}={v}" for k, v in sorted(values.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    values["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(values)


def test_telegram_init_data_verification():
    user = verify_init_data(signed_init_data(), "123:bot-token")
    assert user["id"] == 12345
    assert user["username"] == "tester"


def test_rejects_tampered_init_data():
    raw = signed_init_data().replace("tester", "intruder")
    with pytest.raises(ValueError):
        verify_init_data(raw, "123:bot-token")


def test_favorites_history_reviews_and_vip(tmp_path):
    store = PlatformStore(str(tmp_path / "platform.db"))
    assert store.toggle_favorite(1, "movie", 99, "Test Movie", "/poster.jpg") is True
    assert store.toggle_favorite(1, "movie", 99, "Test Movie", "/poster.jpg") is False
    assert store.favorites(1) == []
    store.record_watch(1, "movie", 99, "Test Movie", "/poster.jpg")
    assert store.history(1)[0]["tmdb_id"] == 99
    store.save_review(1, "movie", 99, 5, "Great")
    assert store.reviews("movie", 99)[0]["rating"] == 5
    store.grant_vip(1, "2030-01-01T00:00:00+00:00")
    assert store.vip_status(1)["status"] == "active"
