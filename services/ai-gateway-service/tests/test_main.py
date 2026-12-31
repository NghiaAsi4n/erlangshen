import httpx
import pytest
from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)
TRUSTED = {"x-user-id": "usr_test", "x-internal-service-secret": main.INTERNAL_SECRET}
SCRIPT = {"project_title": "Erlang Shen Demo", "language": "vi", "tone": "cinematic"}


def test_public_catalog_routes():
    h = client.get("/health").json()
    assert h["service"] == "ai-gateway-service"
    assert "edge_tts" in h["providers_configured"]
    assert len(client.get("/ai/presets").json()["items"]) >= 4
    providers = {v["provider"] for v in client.get("/ai/voices").json()["items"]}
    assert providers == {"vbee", "edge-tts"}


def test_script_and_voice_for_trusted_user():
    s = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED)
    assert s.status_code == 200
    assert len(s.json()["lines"]) == 3
    v = client.post("/ai/voice/synthesize", json={"text": "Xin chào", "provider": "vbee"}, headers=TRUSTED)
    assert v.json()["status"] == "ready"


@pytest.mark.parametrize(
    "headers",
    [{}, {"x-user-id": "usr_test"}, {**TRUSTED, "x-internal-service-secret": "wrong"}, {"x-internal-service-secret": main.INTERNAL_SECRET}],
)
def test_unvouched_requests_are_rejected(headers):
    assert client.post("/ai/script/generate", json=SCRIPT, headers=headers).status_code == 401
    assert client.post("/ai/voice/synthesize", json={"text": "hi"}, headers=headers).status_code == 401


@pytest.mark.parametrize(
    ("upstream", "expected"),
    [
        (httpx.Response(200, json={}), 200),
        (httpx.Response(402, json={}), 402),
        (httpx.Response(403, json={"code": "FORBIDDEN"}), 503),
        (httpx.ConnectError("down"), 503),
    ],
)
def test_quota_fails_closed(monkeypatch, upstream, expected):
    sent = {}

    def fake_post(url, **kwargs):
        sent.update(kwargs["headers"])
        if isinstance(upstream, Exception):
            raise upstream
        return upstream

    monkeypatch.setenv("LICENSE_SERVICE_URL", "http://license")
    monkeypatch.setattr(main.httpx, "post", fake_post)
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == expected
    assert sent["x-internal-service-secret"] == main.INTERNAL_SECRET


def test_production_refuses_missing_or_published_secret(monkeypatch):
    monkeypatch.setattr(main, "IS_DEV", False)
    for value in ("", "short", main.DEV_INTERNAL_SECRET):
        monkeypatch.setenv("INTERNAL_SERVICE_SECRET", value)
        with pytest.raises(RuntimeError):
            main._load_internal_secret()
