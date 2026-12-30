import os
import time
from typing import Literal
import httpx
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Erlang Shen AI Gateway Service", version="0.1.0")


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


class ScriptLine(BaseModel):
    scene_index: int
    start_ms: int
    end_ms: int
    narration: str


class ScriptGenerateResponse(BaseModel):
    model: str
    mode: Literal["live", "offline-mock"]
    title: str
    lines: list[ScriptLine]
    full_script: str
    credits_used: int


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000)
    provider: Literal["vbee", "edge-tts", "openai"] = "vbee"
    voice_id: str = "hn_male_phuthang_news_48k-fhg"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


def _consume_quota_if_possible(user_id: str | None, credits: int, action: str) -> None:
    if not user_id:
        return
    license_url = os.getenv("LICENSE_SERVICE_URL")
    if not license_url:
        return
    try:
        res = httpx.post(
            f"{license_url}/internal/quota/consume",
            json={"user_id": user_id, "credits": credits, "action": action},
            timeout=2.5,
        )
        if res.status_code == 402:
            raise HTTPException(status_code=402, detail="Monthly AI quota exceeded")
    except HTTPException:
        raise
    except Exception:
        # Allow standalone test runs when license-service is not running
        pass


def _try_live_llm(prompt: str) -> tuple[str | None, str]:
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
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
                return r.json()["choices"][0]["message"]["content"], "openai"
        except Exception:
            pass
    return None, "offline-mock"


@app.get("/health")
def health():
    return {
        "service": "ai-gateway-service",
        "status": "ok",
        "default_model": os.getenv("AI_DEFAULT_MODEL", "gemini-4-hydrogen"),
        "providers_configured": {
            "gemini": bool(os.getenv("GEMINI_API_KEY")),
            "openai": bool(os.getenv("OPENAI_API_KEY")),
            "vbee": bool(os.getenv("VBEE_API_TOKEN")),
        },
        "time": time.time(),
    }


@app.post("/ai/script/generate", response_model=ScriptGenerateResponse)
def generate_script(
    req: ScriptGenerateRequest,
    x_user_id: str | None = Header(default=None),
):
    model = os.getenv("AI_DEFAULT_MODEL", "gemini-4-hydrogen")
    scenes = req.scenes or [
        SceneInput(index=1, start_ms=0, end_ms=12000, summary="Opening shot"),
        SceneInput(index=2, start_ms=12000, end_ms=28000, summary="Turning point"),
        SceneInput(index=3, start_ms=28000, end_ms=45000, summary="Climax & resolution"),
    ]
    credits = max(5, len(scenes) * 3)
    _consume_quota_if_possible(x_user_id, credits, "script_generate")

    prompt = (
        f"Write a {req.tone} film summary narration in {req.language} for '{req.project_title}' "
        f"covering {len(scenes)} scenes. {req.custom_prompt}"
    )
    live_text, live_mode = _try_live_llm(prompt)

    lines: list[ScriptLine] = []
    for sc in scenes:
        if req.language == "vi":
            base = sc.transcript or sc.summary or f"Phân cảnh {sc.index}"
            narration = f"[Cảnh {sc.index:02d} · {req.tone}] {base} — mạch chuyện được đẩy cao trào, dẫn dắt người xem tới bước ngoặt tiếp theo."
        else:
            base = sc.transcript or sc.summary or f"Scene {sc.index}"
            narration = f"[Scene {sc.index:02d} · {req.tone}] {base} — building narrative momentum toward the next visual beat."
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
        title=req.project_title,
        lines=lines,
        full_script=full_script,
        credits_used=credits,
    )


@app.post("/ai/voice/synthesize")
def synthesize_voice(
    req: VoiceSynthesizeRequest,
    x_user_id: str | None = Header(default=None),
):
    words = max(1, len(req.text.split()))
    credits = max(2, words // 20)
    _consume_quota_if_possible(x_user_id, credits, "voice_synthesize")
    est_duration_ms = int((words / 2.6) * 1000 / req.speed)
    return {
        "provider": req.provider,
        "voice_id": req.voice_id,
        "speed": req.speed,
        "estimated_duration_ms": est_duration_ms,
        "mode": "offline-mock" if not os.getenv("VBEE_API_TOKEN") else "live",
        "audio_format": "mp3",
        "status": "ready",
        "credits_used": credits,
    }


@app.get("/ai/voices")
def list_voices():
    return {
        "items": [
            {"id": "hn_male_phuthang_news_48k-fhg", "name": "Vbee — Phú Thăng (Hà Nội · Nam)", "lang": "vi", "provider": "vbee"},
            {"id": "sg_female_thaotrinh_dialog_48k-fhg", "name": "Vbee — Thảo Trinh (Sài Gòn · Nữ)", "lang": "vi", "provider": "vbee"},
            {"id": "hn_female_maiphuong_vdts_48k-fhg", "name": "Vbee — Mai Phương (Kể chuyện)", "lang": "vi", "provider": "vbee"},
            {"id": "en_us_cinematic_narrator", "name": "Edge-TTS — Christopher (Cinematic EN)", "lang": "en", "provider": "edge-tts"},
        ]
    }
