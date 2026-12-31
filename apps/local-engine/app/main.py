import asyncio
import base64
import hashlib
import importlib.util
import json
import os
import re
import secrets
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator

app = FastAPI(title="Erlang Shen Local Media & ASR Engine", version="0.1.0")

ALLOWED_ORIGINS = [
    "http://localhost:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
]


def app_data_dir() -> Path:
    base = os.getenv("APPDATA") or os.getenv("HOME") or "."
    return Path(base) / "ErlangShen"


def load_engine_token() -> str:
    """Per-user secret shared with the desktop app through a file only that user can read."""
    from_env = os.getenv("ERLANGSHEN_ENGINE_TOKEN", "").strip()
    if from_env:
        return from_env
    path = app_data_dir() / "engine-token"
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(secrets.token_urlsafe(32))
    except FileExistsError:
        pass
    token = path.read_text(encoding="utf-8").strip()
    if not token:
        raise RuntimeError(f"Engine token file is empty; delete it and restart: {path}")
    return token


ENGINE_TOKEN = load_engine_token()


@app.middleware("http")
async def require_engine_token(request: Request, call_next):
    """Any web page can reach loopback, so everything except /health needs the token."""
    if request.url.path != "/health":
        supplied = request.headers.get("x-engine-token", "").encode("utf-8")
        if not secrets.compare_digest(supplied, ENGINE_TOKEN.encode("utf-8")):
            return JSONResponse({"detail": "Missing or invalid engine token"}, status_code=401)
    return await call_next(request)


# Added last so they run first: preflights are answered and 401s still carry CORS headers.
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "x-engine-token"],
)
# Rejects DNS-rebinding requests, which arrive with an attacker-controlled Host.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

JOBS: dict[str, dict] = {}
JOBS_LOCK = threading.Lock()


def has_binary(name: str) -> bool:
    return shutil.which(name) is not None


def has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def projects_dir() -> Path:
    custom = os.getenv("ERLANGSHEN_PROJECTS_DIR")
    if custom:
        return Path(custom)
    return app_data_dir() / "projects"


def detect_hw_encoders() -> list[str]:
    if not has_binary("ffmpeg"):
        return []
    try:
        proc = subprocess.run(
            ["ffmpeg", "-hide_banner", "-encoders"],
            capture_output=True,
            text=True,
            check=False,
            timeout=5,
        )
        out = proc.stdout or ""
        found = []
        for enc in ["h264_nvenc", "hevc_nvenc", "h264_qsv", "h264_videotoolbox", "h264_vaapi", "libx264"]:
            if re.search(rf"\b{enc}\b", out):
                found.append(enc)
        return found
    except Exception:
        return []


def parse_showinfo_pts_ms(stderr_text: str) -> list[int]:
    pts_list: list[int] = []
    for match in re.finditer(r"pts_time:(\d+(?:\.\d+)?)", stderr_text):
        pts_list.append(int(float(match.group(1)) * 1000))
    return sorted(set(pts_list))


def parse_srt_timestamp_ms(ts: str) -> int:
    match = re.match(r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})", ts.strip())
    if not match:
        return 0
    hh, mm, ss, ms = map(int, match.groups())
    return ((hh * 3600) + (mm * 60) + ss) * 1000 + ms


def parse_srt_segments(raw_text: str) -> list[dict]:
    blocks = re.split(r"\r?\n\r?\n+", raw_text.strip())
    segments: list[dict] = []
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if not lines:
            continue
        ts_idx = next((i for i, ln in enumerate(lines) if "-->" in ln), None)
        if ts_idx is None:
            continue
        parts = lines[ts_idx].split("-->")
        if len(parts) != 2:
            continue
        start_ms = parse_srt_timestamp_ms(parts[0])
        end_ms = parse_srt_timestamp_ms(parts[1])
        text = " ".join(lines[ts_idx + 1 :]).strip()
        if text:
            segments.append({"start_ms": start_ms, "end_ms": max(end_ms, start_ms + 100), "text": text})
    return segments


def is_valid_youtube_url(url: str) -> bool:
    return bool(re.match(r"^https?://(www\.|m\.)?(youtube\.com/(watch\?v=|shorts/|live/)|youtu\.be/)[\w\-]+", url.strip()))


def safe_project_id(project_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_\-]", "", project_id)
    if not cleaned:
        raise HTTPException(status_code=400, detail="Invalid project id")
    return cleaned


def compute_manifest_checksum(payload: dict) -> str:
    data = {k: v for k, v in payload.items() if k != "checksum"}
    canonical = json.dumps(data, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


class IngestRequest(BaseModel):
    video_path: str


class YouTubeIngestRequest(BaseModel):
    url: str
    download: bool = False
    output_dir: str | None = None


class SceneRequest(BaseModel):
    video_path: str
    threshold: float = Field(default=0.3, ge=0.05, le=0.95)


class ThumbnailRequest(BaseModel):
    video_path: str
    timestamp_ms: int = Field(default=0, ge=0)
    width: int = Field(default=320, ge=64, le=1280)


class TranscribeRequest(BaseModel):
    video_path: str
    language: str = "vi"
    srt_path: str | None = None


class ClipSegment(BaseModel):
    start_ms: int = Field(ge=0)
    end_ms: int = Field(gt=0)


class ExportRequest(BaseModel):
    source_path: str
    output_path: str
    clips: list[ClipSegment] = Field(min_length=1)
    audio_path: str | None = None
    resolution: Literal["720p", "1080p", "4k"] = "1080p"
    audio_ducking: bool = True
    narration_volume: float = Field(default=1.0, ge=0.1, le=2.0)
    prefer_hwaccel: bool = True
    async_job: bool = False

    @field_validator("output_path")
    @classmethod
    def _output_must_be_a_video_file(cls, value: str) -> str:
        # ffmpeg reads a leading "-" as an option and "scheme:" as a protocol, and runs with -y
        if value.startswith("-") or re.match(r"^[A-Za-z][A-Za-z0-9+.\-]+:", value):
            raise ValueError("output_path must be a plain file path")
        if Path(value).suffix.lower() not in {".mp4", ".mov", ".mkv"}:
            raise ValueError("output_path must end in .mp4, .mov or .mkv")
        return value


class EsProjectPayload(BaseModel):
    schema_version: Literal["1.0.0"] = "1.0.0"
    id: str
    title: str
    server_label: str = "Local Workstation"
    video_path: str = ""
    youtube_url: str | None = None
    duration_ms: int | None = None
    scenes: list[dict] = Field(default_factory=list)
    script_text: str = ""
    voice: dict = Field(default_factory=lambda: {"provider": "vbee", "voice_id": "hn_male_phuthang_news_48k-fhg", "speed": 1.0})
    export_settings: dict = Field(default_factory=lambda: {"resolution": "1080p", "audio_ducking": True, "narration_volume": 1.0})
    created_at: str | None = None
    updated_at: str | None = None


@app.get("/health")
def health():
    hw = detect_hw_encoders()
    return {
        "service": "erlang-shen-local-engine",
        "status": "ok",
        "ffmpeg_available": has_binary("ffmpeg"),
        "ffprobe_available": has_binary("ffprobe"),
        "yt_dlp_available": has_module("yt_dlp") or has_binary("yt-dlp"),
        "whisper_available": has_module("faster_whisper") or has_module("whisper") or has_binary("whisper"),
        "hw_encoders": hw,
        "recommended_encoder": next((e for e in ["h264_nvenc", "h264_videotoolbox", "h264_qsv", "h264_vaapi", "libx264"] if e in hw), "libx264"),
    }


@app.post("/projects/ingest")
def ingest_video(req: IngestRequest):
    path = Path(req.video_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Video file not found: {req.video_path}")
    if not has_binary("ffprobe"):
        return {
            "path": str(path),
            "size_bytes": path.stat().st_size,
            "mode": "metadata-fallback",
            "note": "Install ffprobe/ffmpeg for full stream probing.",
        }
    proc = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise HTTPException(status_code=400, detail="ffprobe failed to inspect file")
    probe = json.loads(proc.stdout)
    duration_sec = float(probe.get("format", {}).get("duration", 0) or 0)
    return {
        "path": str(path),
        "duration_ms": int(duration_sec * 1000),
        "size_bytes": path.stat().st_size,
        "probe": probe,
    }


@app.post("/projects/ingest/youtube")
def ingest_youtube(req: YouTubeIngestRequest):
    if not is_valid_youtube_url(req.url):
        raise HTTPException(status_code=400, detail="Invalid YouTube URL. Supported: youtube.com/watch?v=, shorts/, youtu.be/")
    if not has_module("yt_dlp"):
        raise HTTPException(
            status_code=503,
            detail="yt-dlp Python package is not installed. Run `pip install yt-dlp` to enable YouTube ingest.",
        )
    import yt_dlp  # type: ignore

    opts: dict = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": not req.download,
    }
    target_dir = Path(req.output_dir) if req.output_dir else (projects_dir() / "downloads")
    if req.download:
        target_dir.mkdir(parents=True, exist_ok=True)
        opts["outtmpl"] = str(target_dir / "%(id)s.%(ext)s")
        opts["format"] = "bestvideo[ext=mp4][height<=1080]+bestaudio[ext=m4a]/best[ext=mp4]/best"

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(req.url, download=req.download)
            local_path = ydl.prepare_filename(info) if req.download else None
            return {
                "url": req.url,
                "video_id": info.get("id"),
                "title": info.get("title"),
                "duration_ms": int((info.get("duration") or 0) * 1000),
                "uploader": info.get("uploader"),
                "thumbnail": info.get("thumbnail"),
                "chapters": info.get("chapters") or [],
                "downloaded": req.download,
                "local_path": local_path,
            }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"YouTube ingest failed: {exc}") from exc


@app.post("/projects/{project_id}/thumbnail")
def extract_thumbnail(project_id: str, req: ThumbnailRequest):
    if not has_binary("ffmpeg"):
        raise HTTPException(status_code=503, detail="FFmpeg is not available")
    if not Path(req.video_path).exists():
        raise HTTPException(status_code=404, detail=f"Video file not found: {req.video_path}")
    ts_sec = req.timestamp_ms / 1000.0
    cmd = [
        "ffmpeg",
        "-ss",
        f"{ts_sec:.3f}",
        "-i",
        req.video_path,
        "-frames:v",
        "1",
        "-vf",
        f"scale={req.width}:-1",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=False)
    if proc.returncode != 0 or not proc.stdout:
        raise HTTPException(status_code=500, detail="Thumbnail extraction failed")
    encoded = base64.b64encode(proc.stdout).decode("ascii")
    return {
        "project_id": project_id,
        "timestamp_ms": req.timestamp_ms,
        "data_url": f"data:image/jpeg;base64,{encoded}",
    }


@app.post("/projects/{project_id}/scenes")
def detect_scenes(project_id: str, req: SceneRequest):
    if has_binary("ffmpeg") and Path(req.video_path).exists():
        cmd = [
            "ffmpeg",
            "-i",
            req.video_path,
            "-filter:v",
            f"select='gt(scene,{req.threshold})',showinfo",
            "-f",
            "null",
            "-",
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        cuts = parse_showinfo_pts_ms(proc.stderr)
        if cuts:
            scenes = []
            prev = 0
            for idx, cut_ms in enumerate(cuts, start=1):
                if cut_ms > prev:
                    scenes.append(
                        {"index": idx, "start_ms": prev, "end_ms": cut_ms, "summary": f"Detected shot #{idx:02d}"}
                    )
                    prev = cut_ms
            if scenes:
                return {"project_id": project_id, "video_path": req.video_path, "ffmpeg_used": True, "scenes": scenes}

    return {
        "project_id": project_id,
        "video_path": req.video_path,
        "ffmpeg_used": False,
        "scenes": [
            {"index": 1, "start_ms": 0, "end_ms": 11500, "summary": "Opening establishing shot"},
            {"index": 2, "start_ms": 11500, "end_ms": 26400, "summary": "Rising conflict beat"},
            {"index": 3, "start_ms": 26400, "end_ms": 42000, "summary": "Climax & resolution"},
        ],
    }


@app.post("/projects/{project_id}/transcribe")
def transcribe_audio(project_id: str, req: TranscribeRequest):
    if req.srt_path and Path(req.srt_path).exists():
        raw = Path(req.srt_path).read_text(encoding="utf-8", errors="ignore")
        segments = parse_srt_segments(raw)
        return {
            "project_id": project_id,
            "mode": "srt-import",
            "language": req.language,
            "text": raw[:8000],
            "segments": segments,
        }

    video = Path(req.video_path)
    if video.exists() and has_module("faster_whisper"):
        try:
            from faster_whisper import WhisperModel  # type: ignore

            model = WhisperModel(os.getenv("WHISPER_MODEL", "base"), compute_type="int8")
            raw_segs, info = model.transcribe(str(video), language=req.language)
            segments = [
                {
                    "start_ms": int(s.start * 1000),
                    "end_ms": int(s.end * 1000),
                    "text": s.text.strip(),
                }
                for s in raw_segs
                if s.text.strip()
            ]
            return {
                "project_id": project_id,
                "mode": "faster-whisper",
                "language": getattr(info, "language", req.language),
                "segments": segments,
            }
        except Exception:
            pass

    return {
        "project_id": project_id,
        "mode": "local-asr-stub",
        "language": req.language,
        "segments": [
            {"start_ms": 0, "end_ms": 11500, "text": "Khung hình mở đầu giới thiệu bối cảnh chính."},
            {"start_ms": 11500, "end_ms": 26400, "text": "Nhân vật bước vào cao trào đối đầu."},
        ],
    }


def _build_export_cmd(req: ExportRequest) -> tuple[list[str], int, str]:
    scale_map = {"720p": "1280:720", "1080p": "1920:1080", "4k": "3840:2160"}
    target_scale = scale_map.get(req.resolution, "1920:1080")
    hw = detect_hw_encoders()
    encoder = "libx264"
    if req.prefer_hwaccel:
        for cand in ["h264_nvenc", "h264_videotoolbox", "h264_qsv", "h264_vaapi"]:
            if cand in hw:
                encoder = cand
                break

    total_ms = sum(max(1, c.end_ms - c.start_ms) for c in req.clips)
    filters = []
    concat_inputs = []
    for i, clip in enumerate(req.clips):
        s = clip.start_ms / 1000.0
        e = clip.end_ms / 1000.0
        filters.append(
            f"[0:v]trim=start={s}:end={e},setpts=PTS-STARTPTS,"
            f"scale={target_scale}:force_original_aspect_ratio=decrease,"
            f"pad={target_scale}:(ow-iw)/2:(oh-ih)/2[v{i}]"
        )
        concat_inputs.append(f"[v{i}]")
    filters.append(f"{''.join(concat_inputs)}concat=n={len(req.clips)}:v=1:a=0[outv]")

    has_narration = bool(req.audio_path and Path(req.audio_path).exists())
    cmd = ["ffmpeg", "-y", "-i", req.source_path]
    if has_narration:
        cmd += ["-i", req.audio_path]  # type: ignore[arg-type]
        if req.audio_ducking:
            filters.append(f"[0:a]volume=0.22[bg];[1:a]volume={req.narration_volume:.2f}[vox];[bg][vox]amix=inputs=2:duration=first:dropout_transition=2[outa]")
        else:
            filters.append(f"[1:a]volume={req.narration_volume:.2f}[outa]")

    cmd += ["-filter_complex", ";".join(filters), "-map", "[outv]"]
    if has_narration:
        cmd += ["-map", "[outa]", "-c:a", "aac", "-shortest"]
    cmd += ["-c:v", encoder]
    if encoder == "libx264":
        cmd += ["-preset", "veryfast", "-crf", "22"]
    cmd += ["-progress", "pipe:1", "-nostats", req.output_path]
    return cmd, total_ms, encoder


def _run_export_job(job_id: str, req: ExportRequest) -> None:
    cmd, total_ms, encoder = _build_export_cmd(req)
    with JOBS_LOCK:
        JOBS[job_id]["status"] = "running"
        JOBS[job_id]["encoder"] = encoder
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        assert proc.stdout is not None
        for line in proc.stdout:
            line = line.strip()
            if line.startswith("out_time_ms="):
                try:
                    cur_us = int(line.split("=", 1)[1])
                    pct = min(99, max(0, int((cur_us / 1000.0) / max(1, total_ms) * 100)))
                    with JOBS_LOCK:
                        JOBS[job_id]["progress_pct"] = pct
                except ValueError:
                    pass
        _, stderr_text = proc.communicate()
        with JOBS_LOCK:
            if proc.returncode == 0:
                JOBS[job_id]["status"] = "completed"
                JOBS[job_id]["progress_pct"] = 100
                JOBS[job_id]["output_path"] = req.output_path
            else:
                JOBS[job_id]["status"] = "failed"
                JOBS[job_id]["error"] = (stderr_text or "")[-400:]
    except Exception as exc:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "failed"
            JOBS[job_id]["error"] = str(exc)


@app.post("/projects/{project_id}/export")
def export_timeline(project_id: str, req: ExportRequest):
    if not has_binary("ffmpeg"):
        raise HTTPException(
            status_code=503,
            detail="FFmpeg is not installed on this machine. Run `winget install Gyan.FFmpeg` to enable local export.",
        )
    if not Path(req.source_path).exists():
        raise HTTPException(status_code=404, detail=f"Source video not found: {req.source_path}")
    if Path(req.output_path).resolve() == Path(req.source_path).resolve():
        raise HTTPException(status_code=400, detail="Output path must differ from the source video")

    if req.async_job:
        job_id = f"job_{uuid.uuid4().hex[:10]}"
        with JOBS_LOCK:
            JOBS[job_id] = {
                "job_id": job_id,
                "project_id": project_id,
                "status": "queued",
                "progress_pct": 0,
                "output_path": req.output_path,
                "clips_rendered": len(req.clips),
                "resolution": req.resolution,
                "encoder": "pending",
                "error": None,
                "created_at": time.time(),
            }
        thread = threading.Thread(target=_run_export_job, args=(job_id, req), daemon=True)
        thread.start()
        return {"job_id": job_id, "status": "queued", "stream_url": f"/jobs/{job_id}/stream"}

    cmd, _, encoder = _build_export_cmd(req)
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"FFmpeg export failed: {proc.stderr[-400:]}")
    return {
        "project_id": project_id,
        "output_path": req.output_path,
        "clips_rendered": len(req.clips),
        "encoder": encoder,
        "resolution": req.resolution,
    }


@app.get("/jobs/{job_id}")
def get_job(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/jobs/{job_id}/stream")
async def stream_job(job_id: str):
    with JOBS_LOCK:
        if job_id not in JOBS:
            raise HTTPException(status_code=404, detail="Job not found")

    async def event_gen():
        while True:
            with JOBS_LOCK:
                job = dict(JOBS.get(job_id, {}))
            yield f"data: {json.dumps(job)}\n\n"
            if job.get("status") in ("completed", "failed"):
                break
            await asyncio.sleep(0.4)

    return StreamingResponse(event_gen(), media_type="text/event-stream")


# Deterministic .esproj manifest persistence
@app.get("/esproj")
def list_esproj():
    root = projects_dir()
    if not root.exists():
        return {"items": []}
    items = []
    for f in sorted(root.glob("*.esproj")):
        try:
            items.append(json.loads(f.read_text(encoding="utf-8")))
        except Exception:
            continue
    return {"items": items}


@app.post("/esproj")
def save_esproj(payload: EsProjectPayload):
    pid = safe_project_id(payload.id)
    root = projects_dir()
    root.mkdir(parents=True, exist_ok=True)
    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    doc = payload.model_dump()
    doc["id"] = pid
    doc["created_at"] = doc.get("created_at") or now_iso
    doc["updated_at"] = now_iso
    doc["checksum"] = compute_manifest_checksum(doc)
    target = root / f"{pid}.esproj"
    target.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"path": str(target), "manifest": doc}


@app.get("/esproj/{project_id}")
def get_esproj(project_id: str):
    pid = safe_project_id(project_id)
    target = projects_dir() / f"{pid}.esproj"
    if not target.exists():
        raise HTTPException(status_code=404, detail="Project manifest not found")
    return {"manifest": json.loads(target.read_text(encoding="utf-8"))}


@app.delete("/esproj/{project_id}")
def delete_esproj(project_id: str):
    pid = safe_project_id(project_id)
    target = projects_dir() / f"{pid}.esproj"
    if not target.exists():
        raise HTTPException(status_code=404, detail="Project manifest not found")
    target.unlink()
    return {"deleted": True, "id": pid}
