import asyncio
import base64
import hmac
import importlib.util
import os
import tempfile
import time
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
    provider: Literal["vbee", "edge-tts", "openai"] = "vbee"
    voice_id: str = "hn_male_phuthang_news_48k-fhg"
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


def _try_live_gemini(prompt: str) -> tuple[str | None, str]:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not gemini_key:
        return None, "offline-mock"
    model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
    try:
        r = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": gemini_key},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.7},
            },
            timeout=25.0,
        )
        if r.status_code == 200:
            candidates = r.json().get("candidates") or []
            if candidates:
                parts = candidates[0].get("content", {}).get("parts") or []
                text = "\n".join(p.get("text", "") for p in parts if p.get("text"))
                if text.strip():
                    return text.strip(), "gemini"
    except Exception:
        pass
    return None, "offline-mock"


def _try_live_openai(prompt: str) -> tuple[str | None, str]:
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not openai_key:
        return None, "offline-mock"
    try:
        r = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {openai_key}"},
            json={
                "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.7,
            },
            timeout=20.0,
        )
        if r.status_code == 200:
            content = r.json()["choices"][0]["message"]["content"]
            if content and content.strip():
                return content.strip(), "openai"
    except Exception:
        pass
    return None, "offline-mock"


def _try_live_llm(prompt: str) -> tuple[str | None, Literal["gemini", "openai", "offline-mock"]]:
    text, provider = _try_live_gemini(prompt)
    if text:
        return text, "gemini"
    text, provider = _try_live_openai(prompt)
    if text:
        return text, "openai"
    return None, "offline-mock"


def _try_live_vbee(text: str, voice_id: str, speed: float) -> dict | None:
    app_id = os.getenv("VBEE_APP_ID", "").strip()
    api_token = os.getenv("VBEE_API_TOKEN", "").strip()
    if not (app_id and api_token):
        return None
    try:
        res = httpx.post(
            "https://vbee.vn/api/v1/tts",
            headers={"Authorization": f"Bearer {api_token}", "Content-Type": "application/json"},
            json={
                "app_id": app_id,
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
        if res.status_code in (200, 201):
            payload = res.json()
            result = payload.get("result") or {}
            audio_link = result.get("audio_link")
            return {
                "audio_url": audio_link,
                "request_id": result.get("request_id"),
                "status": "ready" if audio_link else "processing",
            }
    except Exception:
        pass
    return None


def _try_edge_tts(text: str, voice_id: str, speed: float) -> str | None:
    if not _has_module("edge_tts"):
        return None
    voice_map = {
        "en_us_cinematic_narrator": "en-US-ChristopherNeural",
        "hn_male_phuthang_news_48k-fhg": "vi-VN-NamMinhNeural",
        "sg_female_thaotrinh_dialog_48k-fhg": "vi-VN-HoaiMyNeural",
        "hn_female_maiphuong_vdts_48k-fhg": "vi-VN-HoaiMyNeural",
    }
    edge_voice = voice_map.get(voice_id, voice_id if "Neural" in voice_id else "vi-VN-HoaiMyNeural")
    rate_pct = int(round((speed - 1.0) * 100))
    rate_str = f"{rate_pct:+d}%"

    async def _synth() -> bytes:
        import edge_tts  # type: ignore

        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            communicate = edge_tts.Communicate(text=text, voice=edge_voice, rate=rate_str)
            await communicate.save(tmp_path)
            with open(tmp_path, "rb") as f:
                return f.read()
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    try:
        audio_bytes = asyncio.run(_synth())
        if audio_bytes:
            return "data:audio/mpeg;base64," + base64.b64encode(audio_bytes).decode("ascii")
    except Exception:
        pass
    return None


@app.get("/health")
def health():
    return {
        "service": "ai-gateway-service",
        "status": "ok",
        "default_model": os.getenv("AI_DEFAULT_MODEL", "gemini-4-hydrogen"),
        "providers_configured": {
            "gemini": bool(os.getenv("GEMINI_API_KEY")),
            "openai": bool(os.getenv("OPENAI_API_KEY")),
            "vbee": bool(os.getenv("VBEE_API_TOKEN") and os.getenv("VBEE_APP_ID")),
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
    model = os.getenv("AI_DEFAULT_MODEL", "gemini-4-hydrogen")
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
        f"Scenes:\n{scene_lines}"
    ).strip()
    live_text, provider = _try_live_llm(prompt)

    lines: list[ScriptLine] = []
    for sc in scenes:
        if req.language == "vi":
            base = sc.transcript or sc.summary or f"Phân cảnh {sc.index}"
            narration = (
                f"[Cảnh {sc.index:02d} · {tone}] {base} — mạch chuyện được đẩy cao trào, "
                "dẫn dắt người xem tới bước ngoặt tiếp theo."
            )
        else:
            base = sc.transcript or sc.summary or f"Scene {sc.index}"
            narration = f"[Scene {sc.index:02d} · {tone}] {base} — building narrative momentum toward the next visual beat."
        lines.append(
            ScriptLine(
                scene_index=sc.index,
                start_ms=sc.start_ms,
                end_ms=sc.end_ms,
                narration=narration,
            )
        )
    full_script = live_text if live_text else "\n\n".join(line.narration for line in lines)
    return ScriptGenerateResponse(
        model=model,
        mode="live" if live_text else "offline-mock",
        provider=provider,
        title=req.project_title,
        lines=lines,
        full_script=full_script,
        credits_used=credits,
    )


@app.post("/ai/voice/synthesize")
def synthesize_voice(
    req: VoiceSynthesizeRequest,
    user_id: str = Depends(require_user),
):
    if req.provider == "vbee":
        _check_entitlement(user_id, "vbeeVoiceover")
    words = max(1, len(req.text.split()))
    credits = max(2, words // 20)
    _consume_quota(user_id, credits, "voice_synthesize")
    est_duration_ms = int((words / 2.6) * 1000 / req.speed)

    mode = "offline-mock"
    audio_url: str | None = None
    audio_data_url: str | None = None
    request_id: str | None = None
    status = "ready"

    if req.provider == "vbee":
        vbee_res = _try_live_vbee(req.text, req.voice_id, req.speed)
        if vbee_res:
            mode = "live"
            audio_url = vbee_res.get("audio_url")
            request_id = vbee_res.get("request_id")
            status = vbee_res.get("status", "ready")
    elif req.provider == "edge-tts":
        data_url = _try_edge_tts(req.text, req.voice_id, req.speed)
        if data_url:
            mode = "edge-tts"
            audio_data_url = data_url

    return {
        "provider": req.provider,
        "voice_id": req.voice_id,
        "speed": req.speed,
        "estimated_duration_ms": est_duration_ms,
        "mode": mode,
        "audio_format": "mp3",
        "audio_url": audio_url,
        "audio_data_url": audio_data_url,
        "request_id": request_id,
        "status": status,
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
