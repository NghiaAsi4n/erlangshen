import asyncio
import base64
import hmac
import importlib.util
import json
import logging
import os
import re
import time
from collections.abc import Callable
from typing import Literal
import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

DEV_INTERNAL_SECRET = "erlang_shen_internal_mesh_secret"  # mirrors packages/contracts/src/server.ts
IS_DEV = os.getenv("NODE_ENV") in ("development", "test")


def _load_internal_secret() -> str:
    value = os.getenv("INTERNAL_SERVICE_SECRET", "").strip()
    if IS_DEV:
        return value or DEV_INTERNAL_SECRET
    if len(value) < 32 or value == DEV_INTERNAL_SECRET:
        raise RuntimeError(
            "INTERNAL_SERVICE_SECRET must be set to a private random value of at least 32 characters "
            "(or set NODE_ENV=development for local work)."
        )
    return value


INTERNAL_SECRET = _load_internal_secret()
log = logging.getLogger("uvicorn.error")

app = FastAPI(title="Erlang Shen AI Gateway Service", version="0.1.0")

NARRATIVE_PRESETS = [
    {
        "id": "prs_noir",
        "code": "PRS-01",
        "name": "Noir Suspense Recap",
        "genre": "FILM RECAP",
        "tone": "dramatic",
        "default_tempo": 0.92,
        "description": "Low-register narrative tension with deliberate pauses before every major reveal.",
        "prompt_template": "Recap in noir thriller style. Open with an atmospheric hook, keep sentences crisp, emphasize moral ambiguity and foreshadowing.",
        "pacing_curve": [32, 48, 40, 62, 55, 78, 70, 94, 82, 46],
    },
    {
        "id": "prs_cinema",
        "code": "PRS-02",
        "name": "Cinematic Essay",
        "genre": "SCENE ESSAY",
        "tone": "cinematic",
        "default_tempo": 1.0,
        "description": "Balanced visual storytelling focusing on blocking, lighting motifs, and character arcs.",
        "prompt_template": "Write a reflective video-essay narration connecting visual framing and lighting choices to the protagonist's internal shift.",
        "pacing_curve": [28, 36, 48, 52, 60, 64, 72, 68, 54, 42],
    },
    {
        "id": "prs_doc",
        "code": "PRS-03",
        "name": "Investigative Documentary",
        "genre": "DOCUMENTARY",
        "tone": "documentary",
        "default_tempo": 0.96,
        "description": "Structured chronological exposition grounded in dates, evidence, and witness beats.",
        "prompt_template": "Narrate like an investigative documentary. State key context concisely, separate fact from inference, and transition smoothly between acts.",
        "pacing_curve": [40, 44, 50, 56, 62, 58, 70, 74, 60, 48],
    },
    {
        "id": "prs_short",
        "code": "PRS-04",
        "name": "High-Retention Short",
        "genre": "ANALOG LAB",
        "tone": "fast-paced",
        "default_tempo": 1.18,
        "description": "Punchy 60-90s vertical-ready script built around 3-second pattern interrupts.",
        "prompt_template": "Craft a fast-paced recap under 90 seconds with a bold 3-second opening hook and escalating curiosity loops.",
        "pacing_curve": [82, 68, 76, 84, 72, 90, 86, 95, 88, 64],
    },
]


def _has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


class SceneInput(BaseModel):
    index: int
    start_ms: int
    end_ms: int
    summary: str = ""
    transcript: str = ""


class ScriptGenerateRequest(BaseModel):
    project_title: str = "Untitled Film"
    language: Literal["vi", "en"] = "vi"
    tone: Literal["cinematic", "dramatic", "documentary", "fast-paced"] = "cinematic"
    target_duration_sec: int = Field(default=90, ge=15, le=1800)
    scenes: list[SceneInput] = Field(default_factory=list)
    custom_prompt: str = ""
    preset_id: str | None = None


class ScriptLine(BaseModel):
    scene_index: int
    start_ms: int
    end_ms: int
    narration: str


class ScriptGenerateResponse(BaseModel):
    model: str
    mode: Literal["live", "offline-mock"]
    provider: Literal["gemini", "openai", "offline-mock"]
    title: str
    lines: list[ScriptLine]
    full_script: str
    credits_used: int


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000)
    provider: Literal["vbee", "edge-tts"] = "edge-tts"
    voice_id: str = "vi-VN-NamMinhNeural"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


def require_user(
    x_user_id: str | None = Header(default=None),
    x_internal_service_secret: str | None = Header(default=None),
) -> str:
    """Accept only requests vouched for by api-gateway, which verified the user's JWT."""
    supplied = (x_internal_service_secret or "").encode("utf-8")
    if not x_user_id or not hmac.compare_digest(supplied, INTERNAL_SECRET.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Sign in to use AI features")
    return x_user_id


def _license_post(path: str, payload: dict) -> httpx.Response | None:
    """Call license-service. Returns None only when dev mode runs without one configured."""
    license_url = os.getenv("LICENSE_SERVICE_URL")
    if not license_url:
        if IS_DEV:
            return None
        raise HTTPException(status_code=503, detail="License service is not configured")
    try:
        return httpx.post(
            f"{license_url}{path}",
            json=payload,
            headers={"x-internal-service-secret": INTERNAL_SECRET},
            timeout=2.5,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="License service is unavailable") from exc


def _check_entitlement(user_id: str, feature: str) -> None:
    res = _license_post("/internal/entitlements/check", {"user_id": user_id, "feature": feature})
    if res is None or res.status_code == 200:
        return
    # A refused service call is also a 403, so tell the two apart by the response body
    if res.status_code == 403 and "allowed" in res.json():
        raise HTTPException(status_code=403, detail=f"Current plan does not include {feature}")
    raise HTTPException(status_code=503, detail="Could not verify plan entitlements")


def _consume_quota(user_id: str, credits: int, action: str) -> None:
    res = _license_post("/internal/quota/consume", {"user_id": user_id, "credits": credits, "action": action})
    if res is None or res.status_code == 200:
        return
    if res.status_code == 402:
        raise HTTPException(status_code=402, detail="Monthly AI quota exceeded")
    raise HTTPException(status_code=503, detail="Could not verify AI quota")


def _refund_quota(user_id: str, credits: int, action: str) -> None:
    try:
        res = _license_post("/internal/quota/refund", {"user_id": user_id, "credits": credits, "action": action})
        if res is None or res.status_code == 200:
            return
        reason = f"HTTP {res.status_code}"
    except HTTPException as exc:
        reason = exc.detail
    log.error("could not refund %s credits to %s: %s", credits, user_id, reason)


class ProviderError(Exception):
    """An AI provider did not deliver. The message is safe to log: it holds no key or user text."""


def _provider_post(url: str, **kwargs) -> dict:
    try:
        res = httpx.post(url, **kwargs)
    except httpx.HTTPError as exc:
        raise ProviderError(type(exc).__name__) from exc
    if res.status_code not in (200, 201):
        raise ProviderError(f"HTTP {res.status_code}")
    try:
        return res.json()
    except ValueError as exc:
        raise ProviderError("invalid JSON") from exc


def _call_gemini(prompt: str, model: str) -> str:
    data = _provider_post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"].strip()},
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.7, "responseMimeType": "application/json"},
        },
        timeout=60.0,
    )
    try:
        parts = data["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts if not p.get("thought"))
    except (KeyError, IndexError, TypeError) as exc:
        raise ProviderError("empty response") from exc


def _call_openai(prompt: str, model: str) -> str:
    data = _provider_post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY'].strip()}"},
        json={"model": model, "messages": [{"role": "user", "content": prompt}]},
        timeout=60.0,
    )
    try:
        return data["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError) as exc:
        raise ProviderError("empty response") from exc


def _configured(name: str) -> bool:
    return bool(os.getenv(name, "").strip())


def _llm_providers() -> list[tuple[str, str, Callable[[str, str], str]]]:
    """(provider, model, call) for each provider that has a key, in order of preference."""
    providers = []
    if _configured("GEMINI_API_KEY"):
        providers.append(("gemini", os.getenv("GEMINI_MODEL") or "gemini-3.8-flash", _call_gemini))
    if _configured("OPENAI_API_KEY"):
        providers.append(("openai", os.getenv("OPENAI_MODEL") or "gpt-4o-mini", _call_openai))
    return providers


def _parse_narrations(text: str, count: int) -> list[str]:
    """The model is asked for a JSON array with one narration per scene."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        items = json.loads(text)
    except ValueError as exc:
        raise ProviderError("the script is not JSON") from exc
    if not isinstance(items, list) or len(items) != count or not all(isinstance(i, str) and i.strip() for i in items):
        raise ProviderError(f"expected {count} narrations")
    return [i.strip() for i in items]


def _vbee(text: str, voice_id: str, speed: float) -> bytes:
    data = _provider_post(
        "https://vbee.vn/api/v1/tts",
        headers={"Authorization": f"Bearer {os.environ['VBEE_API_TOKEN'].strip()}"},
        json={
            "app_id": os.environ["VBEE_APP_ID"].strip(),
            "response_type": "indirect",
            "callback_url": os.getenv("VBEE_CALLBACK_URL", "https://example.com/vbee-callback"),
            "input_text": text,
            "voice_code": voice_id,
            "audio_type": "mp3",
            "bitrate": 128,
            "speed_rate": str(speed),
        },
        timeout=20.0,
    )
    link = (data.get("result") or {}).get("audio_link")
    if not link:
        # Vbee can also answer later through a callback, which this service does not receive
        raise ProviderError("Vbee returned no audio link")
    try:
        audio = httpx.get(link, timeout=30.0, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise ProviderError(type(exc).__name__) from exc
    if audio.status_code != 200 or not audio.content:
        raise ProviderError(f"audio download failed with HTTP {audio.status_code}")
    return audio.content


def _edge_tts(text: str, voice_id: str, speed: float) -> bytes:
    import edge_tts

    async def synthesize() -> bytes:
        speech = edge_tts.Communicate(text=text, voice=voice_id, rate=f"{round((speed - 1.0) * 100):+d}%")
        return b"".join([chunk["data"] async for chunk in speech.stream() if chunk["type"] == "audio"])

    try:
        audio = asyncio.run(asyncio.wait_for(synthesize(), timeout=90))
    except Exception as exc:
        raise ProviderError(f"Edge-TTS: {type(exc).__name__}") from exc
    if not audio:
        raise ProviderError("Edge-TTS returned no audio")
    return audio


@app.get("/health")
def health():
    return {
        "service": "ai-gateway-service",
        "status": "ok",
        "providers_configured": {
            "gemini": _configured("GEMINI_API_KEY"),
            "openai": _configured("OPENAI_API_KEY"),
            "vbee": _configured("VBEE_API_TOKEN") and _configured("VBEE_APP_ID"),
            "edge_tts": _has_module("edge_tts"),
        },
        "time": time.time(),
    }


@app.get("/ai/presets")
def list_presets():
    return {"items": NARRATIVE_PRESETS}


@app.post("/ai/script/generate", response_model=ScriptGenerateResponse)
def generate_script(
    req: ScriptGenerateRequest,
    user_id: str = Depends(require_user),
):
    providers = _llm_providers()
    if not providers and not IS_DEV:
        raise HTTPException(status_code=503, detail="No AI provider is configured. Set GEMINI_API_KEY or OPENAI_API_KEY.")
    preset = next((p for p in NARRATIVE_PRESETS if p["id"] == req.preset_id), None)
    tone = preset["tone"] if preset else req.tone
    scenes = req.scenes or [
        SceneInput(index=1, start_ms=0, end_ms=12000, summary="Opening shot"),
        SceneInput(index=2, start_ms=12000, end_ms=28000, summary="Turning point"),
        SceneInput(index=3, start_ms=28000, end_ms=45000, summary="Climax & resolution"),
    ]
    credits = max(5, len(scenes) * 3)
    _consume_quota(user_id, credits, "script_generate")

    scene_lines = "\n".join(
        f"- Scene {s.index:02d} ({s.start_ms/1000:.1f}s-{s.end_ms/1000:.1f}s): {s.summary} {s.transcript}".strip()
        for s in scenes
    )
    preset_instruction = preset["prompt_template"] if preset else ""
    prompt = (
        f"Write a {tone} film summary narration in {req.language} (target ~{req.target_duration_sec}s) "
        f"for '{req.project_title}'.\n"
        f"{preset_instruction}\n"
        f"{req.custom_prompt}\n\n"
        f"Scenes:\n{scene_lines}\n\n"
        f"Reply with only a JSON array of exactly {len(scenes)} strings: the narration of each scene, in order, "
        "without scene numbers or stage directions."
    ).strip()

    model, provider, narrations = "offline-mock", "offline-mock", []
    for provider, model, call in providers:
        try:
            narrations = _parse_narrations(call(prompt, model), len(scenes))
            break
        except ProviderError as exc:
            log.warning("%s (%s) failed: %s", provider, model, exc)
    if providers and not narrations:
        _refund_quota(user_id, credits, "script_generate_refund")
        raise HTTPException(status_code=502, detail="The AI provider failed. Your credits were returned; try again.")
    if not providers:  # dev mode only, and labelled as such in the response
        narrations = [f"[offline-mock] {s.transcript or s.summary or f'Scene {s.index}'}" for s in scenes]

    return ScriptGenerateResponse(
        model=model,
        mode="live" if providers else "offline-mock",
        provider=provider,
        title=req.project_title,
        lines=[
            ScriptLine(scene_index=s.index, start_ms=s.start_ms, end_ms=s.end_ms, narration=n)
            for s, n in zip(scenes, narrations)
        ],
        full_script="\n\n".join(narrations),
        credits_used=credits,
    )


@app.post("/ai/voice/synthesize")
def synthesize_voice(
    req: VoiceSynthesizeRequest,
    user_id: str = Depends(require_user),
):
    if req.provider == "vbee":
        _check_entitlement(user_id, "vbeeVoiceover")
        if not (_configured("VBEE_APP_ID") and _configured("VBEE_API_TOKEN")):
            raise HTTPException(status_code=503, detail="Vbee is not configured. Choose an Edge-TTS voice instead.")
    words = len(req.text.split())
    credits = max(2, words // 20)
    _consume_quota(user_id, credits, "voice_synthesize")
    try:
        audio = (_vbee if req.provider == "vbee" else _edge_tts)(req.text, req.voice_id, req.speed)
    except ProviderError as exc:
        log.warning("voice synthesis failed: %s", exc)
        _refund_quota(user_id, credits, "voice_synthesize_refund")
        raise HTTPException(
            status_code=502, detail="Voice synthesis failed. Your credits were returned; try again."
        ) from exc
    return {
        "provider": req.provider,
        "voice_id": req.voice_id,
        "speed": req.speed,
        "estimated_duration_ms": int((max(1, words) / 2.6) * 1000 / req.speed),
        "audio_data_url": "data:audio/mpeg;base64," + base64.b64encode(audio).decode("ascii"),
        "credits_used": credits,
    }


@app.get("/ai/voices")
def list_voices():
    return {
        "items": [
            {"id": "hn_male_phuthang_news_48k-fhg", "name": "Vbee — Phú Thăng (Hà Nội · Nam)", "lang": "vi", "provider": "vbee"},
            {"id": "sg_female_thaotrinh_dialog_48k-fhg", "name": "Vbee — Thảo Trinh (Sài Gòn · Nữ)", "lang": "vi", "provider": "vbee"},
            {"id": "hn_female_maiphuong_vdts_48k-fhg", "name": "Vbee — Mai Phương (Kể chuyện)", "lang": "vi", "provider": "vbee"},
            {"id": "vi-VN-NamMinhNeural", "name": "Edge-TTS — Nam Minh (Tiếng Việt · Nam)", "lang": "vi", "provider": "edge-tts"},
            {"id": "vi-VN-HoaiMyNeural", "name": "Edge-TTS — Hoài My (Tiếng Việt · Nữ)", "lang": "vi", "provider": "edge-tts"},
            {"id": "en-US-ChristopherNeural", "name": "Edge-TTS — Christopher (Cinematic EN)", "lang": "en", "provider": "edge-tts"},
        ]
    }
