import base64

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)
TRUSTED = {"x-user-id": "usr_test", "x-internal-service-secret": main.INTERNAL_SECRET}
SCENES = [
    {"index": 1, "start_ms": 0, "end_ms": 40_000, "summary": "Shot 01", "transcript": "Ta là Nhị Lang."},
    {"index": 2, "start_ms": 40_000, "end_ms": 80_000, "summary": "Shot 02"},
    {"index": 5, "start_ms": 80_000, "end_ms": 120_000, "summary": "Trận chiến cuối"},
]
SCRIPT = {"project_title": "Erlang Shen Demo", "language": "vi", "tone": "cinematic", "scenes": SCENES}


def test_public_catalog_routes():
    h = client.get("/health").json()
    assert h["service"] == "ai-gateway-service"
    assert "edge_tts" in h["providers_configured"]
    assert len(client.get("/ai/presets").json()["items"]) >= 4


def test_vbee_voices_are_listed_only_with_credentials(monkeypatch):
    def providers():
        return {v["provider"] for v in client.get("/ai/voices").json()["items"]}

    assert providers() == {"edge-tts"}
    monkeypatch.setenv("VBEE_APP_ID", "app")
    assert providers() == {"edge-tts"}
    monkeypatch.setenv("VBEE_API_TOKEN", "token")
    assert providers() == {"vbee", "edge-tts"}


def test_dev_mode_without_keys_is_labelled_as_mock_and_free(ledger):
    s = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED)
    assert s.status_code == 200
    assert (s.json()["mode"], len(s.json()["lines"]), s.json()["credits_used"]) == ("offline-mock", 3, 0)
    assert ledger == []
    v = client.post("/ai/voice/synthesize", json={"text": "Xin chào", "provider": "vbee"}, headers=TRUSTED)
    assert v.status_code == 503


def test_production_without_keys_refuses_before_charging(monkeypatch):
    monkeypatch.setattr(main, "IS_DEV", False)
    monkeypatch.setattr(main, "_consume_quota", lambda *a: pytest.fail("charged"))
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == 503


@pytest.fixture
def ledger(monkeypatch):
    entries = []

    def consume(user, credits, action):
        entries.append(credits)
        return len(entries)

    def close(user, charge_id, outcome):
        if outcome == "refund":
            entries.append(-entries[charge_id - 1])

    monkeypatch.setattr(main, "_consume_quota", consume)
    monkeypatch.setattr(main, "_close_charge", close)
    return entries


@pytest.mark.parametrize(
    ("narrate", "status", "closed"),
    [
        (lambda *a: '[{"scene": 1, "narration": "Một"}]', 200, "settle"),
        (lambda *a: "not JSON", 502, "refund"),
        (lambda *a: 1 / 0, 500, "refund"),  # a bug in this service must not cost the user credits either
    ],
)
@pytest.mark.parametrize("closing_works", [True, False])
def test_each_charge_is_settled_or_refunded(monkeypatch, narrate, status, closed, closing_works):
    calls = []

    def post(path, payload):
        calls.append((path, payload))
        if path.endswith("consume"):
            return httpx.Response(200, json={"charge_id": 7})
        if not closing_works:
            raise main.HTTPException(status_code=503, detail="down")
        return httpx.Response(200, json={"ok": True})

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main, "_license_post", post)
    monkeypatch.setattr(main, "_call_gemini", narrate)
    safe_client = TestClient(main.app, raise_server_exceptions=False)
    assert safe_client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == status
    assert [path for path, _ in calls] == ["/internal/quota/consume", f"/internal/quota/{closed}"]
    assert calls[1][1] == {"user_id": TRUSTED["x-user-id"], "charge_id": 7}


def gemini(text):
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def test_live_script_keeps_the_scenes_the_model_chose_in_film_order(monkeypatch, ledger):
    prompts = []

    def post(url, **kw):
        prompts.append(kw["json"]["contents"][0]["parts"][0]["text"])
        return gemini('```json\n[{"scene": 5, "narration": "Kết"}, {"scene": 1, "narration": "Mở"}]\n```')

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main.httpx, "post", post)
    body = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).json()
    assert (body["mode"], body["provider"]) == ("live", "gemini")
    assert [(line["scene_index"], line["narration"]) for line in body["lines"]] == [(1, "Mở"), (5, "Kết")]
    assert body["full_script"] == "Mở\n\nKết"
    assert ledger == [body["credits_used"]]
    assert "Ta là Nhị Lang." in prompts[0] and "Choose the ones" in prompts[0]


def openai(content):
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


@pytest.mark.parametrize("reply", [httpx.Response(403), httpx.ReadTimeout("slow"), httpx.Response(200, json={}), gemini("not json"),
                                   gemini("[]"), gemini('[{"scene": 9, "narration": "Một"}]')])
def test_openai_takes_over_when_gemini_fails(monkeypatch, ledger, reply):
    def post(url, **kw):
        if "api.openai.com" in url:
            return openai('[{"scene": 1, "narration": "Mở"}]')
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("OPENAI_API_KEY", "openai-key")
    monkeypatch.setattr(main.httpx, "post", post)
    body = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).json()
    assert (body["provider"], body["full_script"]) == ("openai", "Mở")
    assert ledger == [body["credits_used"]]


def test_the_user_can_pick_any_listed_model_and_gets_no_other(monkeypatch, ledger):
    urls = []

    def post(url, **kw):
        urls.append(url)
        return httpx.Response(500) if "lite" in url else gemini('[{"scene": 1, "narration": "Mở"}]')

    assert client.get("/ai/models").json() == {"items": []}
    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("OPENAI_API_KEY", "openai-key")
    monkeypatch.setattr(main.httpx, "post", post)
    ids = [m["id"] for m in client.get("/ai/models").json()["items"]]
    assert ids == ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gpt-4o-mini"]

    def generate(model):
        return client.post("/ai/script/generate", json={**SCRIPT, "model": model}, headers=TRUSTED)

    assert generate("gemini-3.8-flash").json()["model"] == "gemini-3.8-flash"
    assert generate("gemini-1").status_code == 409
    assert len(ledger) == 1
    assert generate("gemini-3.5-flash-lite").status_code == 502
    assert sum(ledger) == ledger[0]
    assert [u.split("/")[-1] for u in urls] == ["gemini-3.8-flash:generateContent", "gemini-3.5-flash-lite:generateContent"]


def test_effort_reaches_only_models_that_take_it(monkeypatch, ledger):
    levels = []

    def post(url, **kw):
        levels.append(kw["json"]["generationConfig"].get("thinkingConfig"))
        return gemini('[{"scene": 1, "narration": "Mở"}]')

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-old")
    monkeypatch.setattr(main.httpx, "post", post)
    assert [m["efforts"] for m in client.get("/ai/models").json()["items"]] == [[], main.EFFORTS, main.EFFORTS]
    for model, effort, status in [("gemini-old", "high", 200), ("gemini-3.8-flash", "high", 200), ("gemini-3.8-flash", "max", 422)]:
        res = client.post("/ai/script/generate", json={**SCRIPT, "model": model, "effort": effort}, headers=TRUSTED)
        assert res.status_code == status
    assert levels == [None, {"thinkingLevel": "HIGH"}]


def test_deepseek_writes_when_gemini_fails_and_can_be_picked(monkeypatch, ledger):
    sent = []

    def post(url, **kw):
        if "api.deepseek.com" not in url:
            return httpx.Response(503)
        sent.append((kw["headers"]["Authorization"], kw["json"]["model"], kw["json"]["reasoning_effort"]))
        return openai('[{"scene": 1, "narration": "Mở"}]')

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "deepseek-key")
    monkeypatch.setattr(main.httpx, "post", post)
    for choice in ({}, {"model": "deepseek-v4-pro", "effort": "high"}):
        body = client.post("/ai/script/generate", json={**SCRIPT, **choice}, headers=TRUSTED).json()
        assert (body["provider"], body["full_script"]) == ("deepseek", "Mở")
    assert sent == [("Bearer deepseek-key", "deepseek-flash", "high"), ("Bearer deepseek-key", "deepseek-v4-pro", "max")]


@pytest.mark.parametrize("refusal, used, status", [
    (400, ["new", "old"], 200), (402, ["new", "old"], 200), (429, ["new", "old"], 200), (503, ["new"], 502),
])
def test_next_gemini_key_is_used_only_when_one_is_refused(monkeypatch, ledger, caplog, refusal, used, status):
    sent = []

    def post(url, **kw):
        sent.append(kw["headers"]["x-goog-api-key"])
        return httpx.Response(refusal) if sent[-1] == "new" else gemini('[{"scene": 1, "narration": "Mở"}]')

    monkeypatch.setenv("GEMINI_API_KEY", "new, old,")
    monkeypatch.setattr(main.httpx, "post", post)
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == status
    assert sent == used
    assert "old" not in caplog.text


def test_third_party_runs_only_when_it_is_picked_or_alone(monkeypatch, ledger):
    sent = []

    def post(url, **kw):
        if "googleapis.com" in url:
            return httpx.Response(429)
        sent.append((url, kw["headers"]["Authorization"], kw["json"]["model"]))
        return openai('[{"scene": 1, "narration": "Mở"}]')

    monkeypatch.setenv("GEMINI_API_KEY", "google-key")
    monkeypatch.setenv("THIRD_PARTY_API_KEY", "other-key")
    monkeypatch.setenv("THIRD_PARTY_MODELS", "cheap, strong")
    monkeypatch.setattr(main.httpx, "post", post)
    for url in ("", "http://other.test/v1"):  # no address, or one that would send the key unencrypted
        monkeypatch.setenv("THIRD_PARTY_BASE_URL", url)
        assert {m["provider"] for m in client.get("/ai/models").json()["items"]} == {"gemini"}
    monkeypatch.setenv("THIRD_PARTY_BASE_URL", "https://other.test/v1/")
    others = [m for m in client.get("/ai/models").json()["items"] if m["provider"] == "third-party"]
    assert others == [{"id": "cheap", "provider": "third-party", "efforts": []}, {"id": "strong", "provider": "third-party", "efforts": []}]
    assert client.get("/ai/models").json()["items"][0]["provider"] == "gemini"

    monkeypatch.setenv("DEEPSEEK_API_KEY", "ds-key")
    listed = [m["provider"] for m in client.get("/ai/models").json()["items"]]
    assert list(dict.fromkeys(listed)) == ["gemini", "third-party", "deepseek"]
    monkeypatch.delenv("GEMINI_API_KEY")  # the first one is what runs by default, never the third party
    assert client.get("/ai/models").json()["items"][0]["provider"] == "deepseek"
    monkeypatch.delenv("DEEPSEEK_API_KEY")
    monkeypatch.setenv("GEMINI_API_KEY", "google-key")

    # Gemini fails: that is an error, not a reason to spend the balance of the third party
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == 502
    assert sent == [] and sum(ledger) == 0

    picked = client.post("/ai/script/generate", json={**SCRIPT, "model": "strong"}, headers=TRUSTED).json()
    monkeypatch.delenv("GEMINI_API_KEY")
    alone = client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).json()
    assert picked["provider"] == alone["provider"] == "third-party"
    url = "https://other.test/v1/chat/completions"
    assert sent == [(url, "Bearer other-key", "strong"), (url, "Bearer other-key", "cheap")]


def test_short_film_uses_every_scene():
    req = main.ScriptGenerateRequest(**{**SCRIPT, "target_duration_sec": 120})
    assert "Use every scene." in main._script_prompt(req, "cinematic", "")


def test_script_needs_real_scenes_and_its_price_is_capped(monkeypatch, ledger):
    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main.httpx, "post", lambda url, **kw: gemini('[{"scene": 7, "narration": "Một"}]'))
    shots = [{"index": i, "start_ms": i * 1000, "end_ms": i * 1000 + 999} for i in range(900)]
    for scenes, status in [([], 422), ([SCENES[0], SCENES[0]], 422), (shots, 200)]:
        res = client.post("/ai/script/generate", json={**SCRIPT, "scenes": scenes}, headers=TRUSTED)
        assert res.status_code == status
    assert ledger == [main.MAX_SCRIPT_CREDITS]


@pytest.mark.parametrize("reply", [httpx.Response(500), httpx.ReadTimeout("slow"), gemini("not json"), gemini("[]"),
                                   gemini('["Một"]'), gemini('[{"scene": 9, "narration": "Một"}]')])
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


def test_voice_records_each_scene_in_order_for_the_price_of_one_script(monkeypatch, ledger):
    parts = [f"cảnh số {i}" for i in range(8)]
    monkeypatch.setattr(main, "_edge_tts", lambda text, voice, speed: text.encode())
    body = client.post("/ai/voice/synthesize", json={"parts": parts}, headers=TRUSTED).json()
    heard = [base64.b64decode(url.split(",")[1]).decode() for url in body["parts"]]
    assert heard == parts
    assert base64.b64decode(body["audio_data_url"].split(",")[1]).decode() == "".join(parts)
    assert ledger == [2]

    def fail_on_the_last(text, voice, speed):
        if text == parts[-1]:
            raise main.ProviderError("down")
        return b"mp3"

    monkeypatch.setattr(main, "_edge_tts", fail_on_the_last)
    assert client.post("/ai/voice/synthesize", json={"parts": parts}, headers=TRUSTED).status_code == 502
    assert sum(ledger) == 2


@pytest.mark.parametrize("body", [{}, {"text": "a", "parts": ["b"]}, {"parts": ["a", " "]}, {"parts": ["a" * 6000] * 2}])
def test_voice_needs_either_a_text_or_parts(ledger, body):
    assert client.post("/ai/voice/synthesize", json=body, headers=TRUSTED).status_code == 422
    assert ledger == []


def test_script_has_one_paragraph_per_scene_that_fits_the_scene(monkeypatch, ledger):
    prompts = []

    def post(url, **kw):
        prompts.append(kw["json"]["contents"][0]["parts"][0]["text"])
        return gemini('[{"scene": 1, "narration": "Mở\\n\\nđầu"}]')

    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main.httpx, "post", post)
    scenes = [{"index": 1, "start_ms": 0, "end_ms": 10000}]
    body = client.post("/ai/script/generate", json={**SCRIPT, "scenes": scenes}, headers=TRUSTED).json()
    assert body["full_script"] == "Mở đầu"
    assert "at most 26 words" in prompts[0]


def test_dropped_voice_connection_is_retried(monkeypatch):
    import edge_tts

    calls = []

    class Communicate:
        def __init__(self, **options):
            calls.append(options)

        async def stream(self):
            yield {"type": "audio", "data": b"half"}
            if len(calls) < succeeds_at:
                raise ConnectionError
            yield {"type": "audio", "data": b"+rest"}

    monkeypatch.setattr(edge_tts, "Communicate", Communicate)
    pauses = []
    monkeypatch.setattr(main.time, "sleep", pauses.append)
    succeeds_at = 7
    assert main._edge_tts("Xin chào", "vi-VN-NamMinhNeural", 1.0) == b"half+rest"
    assert sum(pauses) >= 15  # long enough to outlast a short outage
    calls.clear()
    succeeds_at = 99
    with pytest.raises(main.ProviderError):
        main._edge_tts("Xin chào", "vi-VN-NamMinhNeural", 1.0)
    assert len(calls) == 7


def test_hanging_voice_connection_is_replaced(monkeypatch):
    import asyncio

    import edge_tts

    calls = []

    class Communicate:
        def __init__(self, **options):
            calls.append(options)

        async def stream(self):
            yield {"type": "audio", "data": b"half"}
            if len(calls) == 1:
                await asyncio.sleep(60)
            for _ in range(4):  # a long text takes longer than the limit, but never goes silent
                await asyncio.sleep(0.1)
                yield {"type": "audio", "data": b"+"}

    monkeypatch.setattr(edge_tts, "Communicate", Communicate)
    monkeypatch.setattr(main, "EDGE_TTS_SILENCE_SEC", 0.3)
    monkeypatch.setattr(main.time, "sleep", lambda s: None)
    assert main._edge_tts("Xin chào", "vi-VN-NamMinhNeural", 1.0) == b"half++++"
    assert len(calls) == 2


def test_voice_stops_at_the_first_scene_that_fails(monkeypatch, ledger):
    asked = []

    def fail(text, voice, speed):
        asked.append(text)
        main.time.sleep(0.02)
        raise main.ProviderError("down")

    monkeypatch.setattr(main, "_edge_tts", fail)
    res = client.post("/ai/voice/synthesize", json={"parts": [f"cảnh {i}" for i in range(200)]}, headers=TRUSTED)
    assert res.status_code == 502 and sum(ledger) == 0
    assert len(asked) < 100  # the scenes still waiting are not tried, one after another, for minutes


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
        (httpx.Response(200, json={"charge_id": 1}), 200),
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
    monkeypatch.setenv("GEMINI_API_KEY", "key")
    monkeypatch.setattr(main, "_call_gemini", lambda prompt, model, effort: '[{"scene": 1, "narration": "Một"}]')
    monkeypatch.setattr(main.httpx, "post", fake_post)
    assert client.post("/ai/script/generate", json=SCRIPT, headers=TRUSTED).status_code == expected
    assert sent["x-internal-service-secret"] == main.INTERNAL_SECRET


def test_production_refuses_missing_or_published_secret(monkeypatch):
    monkeypatch.setattr(main, "IS_DEV", False)
    for value in ("", "short", main.DEV_INTERNAL_SECRET):
        monkeypatch.setenv("INTERNAL_SERVICE_SECRET", value)
        with pytest.raises(RuntimeError):
            main._load_internal_secret()
