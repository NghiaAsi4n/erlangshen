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


def test_dev_mode_without_keys_is_labelled_as_mock():
    s = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED)
    assert s.status_code == 200
    assert (s.json()["mode"], len(s.json()["lines"])) == ("offline-mock", 3)
    v = client.post("/ai/voice/synthesize", json={"text": "Xin chào", "provider": "vbee"}, headers=TRUSTED)
    assert v.status_code == 503


def test_production_without_keys_refuses_before_charging(monkeypatch):
    monkeypatch.setattr(main, "IS_DEV", False)
    monkeypatch.setattr(main, "_consume_quota", lambda *a: pytest.fail("charged"))
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == 503


@pytest.fixture
def ledger(monkeypatch):
    entries = []
    monkeypatch.setattr(main, "_consume_quota", lambda user, credits, action: entries.append(credits))
    monkeypatch.setattr(main, "_refund_quota", lambda user, credits, action: entries.append(-credits))
    return entries


def gemini(text):
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def test_live_script_returns_the_models_lines(monkeypatch, ledger):
    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main.httpx, "post", lambda url, **kw: gemini('```json\n["Một", "Hai", "Ba"]\n```'))
    body = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).json()
    assert (body["mode"], body["provider"]) == ("live", "gemini")
    assert [line["narration"] for line in body["lines"]] == ["Một", "Hai", "Ba"]
    assert body["full_script"] == "Một\n\nHai\n\nBa"
    assert ledger == [body["credits_used"]]


@pytest.mark.parametrize("reply", [httpx.Response(500), httpx.ReadTimeout("slow"), gemini("not json"), gemini('["Một"]')])
def test_failed_script_is_an_error_and_refunded(monkeypatch, ledger, reply):
    def post(url, **kwargs):
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main.httpx, "post", post)
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == 502
    assert len(ledger) == 2 and sum(ledger) == 0


def test_voice_returns_audio_or_refunds(monkeypatch, ledger):
    body = {"text": "Xin chào", "provider": "edge-tts"}
    monkeypatch.setattr(main, "_edge_tts", lambda *a: b"mp3")
    ok = client.post("/ai/voice/synthesize", json=body, headers=TRUSTED)
    assert ok.json()["audio_data_url"] == "data:audio/mpeg;base64,bXAz"

    def fail(*args):
        raise main.ProviderError("down")

    monkeypatch.setattr(main, "_edge_tts", fail)
    assert client.post("/ai/voice/synthesize", json=body, headers=TRUSTED).status_code == 502
    assert sum(ledger) == ok.json()["credits_used"]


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
