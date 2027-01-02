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
import wave
from functools import lru_cache
from pathlib import Path
from typing import Literal
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator, model_validator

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

# Preferred first
ENCODERS = ["h264_nvenc", "h264_videotoolbox", "h264_qsv", "h264_amf", "libx264"]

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


def run_tool(cmd: list[str], timeout: float | None = None) -> subprocess.CompletedProcess[str]:
    """Run ffmpeg/ffprobe. They print UTF-8 whatever the Windows code page is, e.g. in file names."""
    return subprocess.run(
        cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False, timeout=timeout
    )


@lru_cache(maxsize=1)
def detect_hw_encoders() -> list[str]:
    """H.264 encoders that work here. ffmpeg also lists those whose GPU or driver is missing."""
    if not has_binary("ffmpeg"):
        return []

    def works(encoder: str) -> bool:
        probe = ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=size=640x360:rate=30", "-frames:v", "5"]
        try:
            return run_tool([*probe, "-c:v", encoder, "-f", "null", "-"], timeout=10).returncode == 0
        except subprocess.TimeoutExpired:
            return False

    return [e for e in ENCODERS if works(e)]


def require_tools(*names: str) -> None:
    missing = [n for n in names if not has_binary(n)]
    if missing:
        raise HTTPException(
            status_code=503,
            detail=f"{' and '.join(missing)} not found. Install FFmpeg (`winget install Gyan.FFmpeg`) and restart the engine.",
        )


def require_file(path: str, label: str) -> None:
    if not Path(path).is_file():
        raise HTTPException(status_code=404, detail=f"{label} not found: {path}")


def probe_media(path: str) -> dict:
    proc = run_tool(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path])
    if proc.returncode != 0:
        raise HTTPException(status_code=400, detail=f"Not a readable media file: {path}")
    return json.loads(proc.stdout)


def media_duration_ms(probe: dict) -> int:
    return int(float(probe.get("format", {}).get("duration") or 0) * 1000)


def has_stream(probe: dict, kind: str) -> bool:
    return any(st.get("codec_type") == kind for st in probe.get("streams", []))


def parse_showinfo_pts_ms(stderr_text: str) -> list[int]:
    pts_list: list[int] = []
    for match in re.finditer(r"pts_time:(\d+(?:\.\d+)?)", stderr_text):
        pts_list.append(int(float(match.group(1)) * 1000))
    return sorted(set(pts_list))


def parse_srt_timestamp_ms(ts: str) -> int:
    match = re.match(r"(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{3})", ts.strip())  # WebVTT may leave the hours out
    if not match:
        return 0
    hh, mm, ss, ms = (int(g or 0) for g in match.groups())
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
        text = re.sub(r"<[^>]*>|\{\\[^}]*\}", "", " ".join(lines[ts_idx + 1 :])).strip()  # styling tags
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
    language: str | None = None  # detected from the sound when not given
    srt_path: str | None = None
    async_job: bool = False


class NarrationRequest(BaseModel):
    audio_data_url: str = Field(max_length=40_000_000, pattern=r"^data:audio/(mpeg|mp3);base64,")


class ClipSegment(BaseModel):
    start_ms: int = Field(ge=0)
    end_ms: int = Field(gt=0)
    narration_path: str | None = None  # spoken from the moment this clip starts

    @model_validator(mode="after")
    def _must_not_be_empty(self):
        if self.end_ms <= self.start_ms:
            raise ValueError("end_ms must be after start_ms")
        return self


class ExportRequest(BaseModel):
    source_path: str
    output_path: str
    clips: list[ClipSegment] = Field(min_length=1)
    audio_path: str | None = None  # one voiceover for the whole film, instead of narration per clip
    resolution: Literal["720p", "1080p", "4k"] = "1080p"
    audio_ducking: bool = True
    narration_volume: float = Field(default=1.0, ge=0.1, le=2.0)
    prefer_hwaccel: bool = True
    async_job: bool = False

    @model_validator(mode="after")
    def _one_kind_of_narration(self):
        if self.audio_path and any(c.narration_path for c in self.clips):
            raise ValueError("send either audio_path or narration_path per clip")
        return self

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


def export_target(output_path: str) -> Path:
    """A bare file name goes to the exports folder, not to wherever the engine was started."""
    path = Path(output_path).expanduser()
    return path if path.is_absolute() else projects_dir() / "exports" / path


@app.get("/health")
def health():
    hw = detect_hw_encoders()
    return {
        "service": "erlang-shen-local-engine",
        "status": "ok",
        "ffmpeg_available": has_binary("ffmpeg"),
        "ffprobe_available": has_binary("ffprobe"),
        "yt_dlp_available": has_module("yt_dlp") or has_binary("yt-dlp"),
        "whisper_available": has_module("faster_whisper"),
        "hw_encoders": hw,
        "recommended_encoder": hw[0] if hw else "libx264",
    }


@app.post("/projects/ingest")
def ingest_video(req: IngestRequest):
    require_tools("ffprobe")
    require_file(req.video_path, "Video file")
    probe = probe_media(req.video_path)
    return {
        "path": req.video_path,
        "duration_ms": media_duration_ms(probe),
        "size_bytes": Path(req.video_path).stat().st_size,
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
            # Not prepare_filename: merging video and audio can change the extension
            local_path = info["requested_downloads"][0]["filepath"] if req.download else None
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
    require_tools("ffmpeg")
    require_file(req.video_path, "Video file")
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
    require_tools("ffmpeg", "ffprobe")
    require_file(req.video_path, "Video file")
    probe = probe_media(req.video_path)
    duration_ms = media_duration_ms(probe)
    if not has_stream(probe, "video") or duration_ms <= 0:
        raise HTTPException(status_code=400, detail="The file has no video stream")
    proc = run_tool(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", req.video_path, "-an"]
        + ["-filter:v", f"select='gt(scene,{req.threshold})',showinfo", "-f", "null", "-"]
    )
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"Scene detection failed: {proc.stderr[-400:]}")
    # Each cut ends one scene; the end of the file ends the last one
    cuts = [c for c in parse_showinfo_pts_ms(proc.stderr) if 0 < c < duration_ms]
    bounds = [0, *cuts, duration_ms]
    scenes = [
        {"index": i, "start_ms": start, "end_ms": end, "summary": f"Shot {i:02d}"}
        for i, (start, end) in enumerate(zip(bounds, bounds[1:]), start=1)
    ]
    return {"project_id": project_id, "video_path": req.video_path, "duration_ms": duration_ms, "scenes": scenes}


def read_subtitle_text(path: Path) -> str:
    """Older Vietnamese subtitle files are often UTF-16 or Windows-1258 rather than UTF-8."""
    raw = path.read_bytes()
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16", errors="replace")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1258", errors="replace")


@lru_cache(maxsize=1)
def load_speech_model():
    """Downloaded on first use. On the CPU, because a GPU also needs CUDA libraries that may be missing."""
    from faster_whisper import WhisperModel  # type: ignore

    return WhisperModel(os.getenv("WHISPER_MODEL") or "small", device="cpu", compute_type="int8")


def decode_speech(video_path: str):
    """Mono 16 kHz samples. FFmpeg does this because faster-whisper's own decoder breaks with newer PyAV versions."""
    import numpy as np

    cmd = ["ffmpeg", "-v", "error", "-i", video_path, "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"]
    proc = subprocess.run(cmd, capture_output=True, check=False)
    if proc.returncode != 0 or not proc.stdout:
        raise RuntimeError(f"could not read the sound: {proc.stderr.decode('utf-8', 'replace')[-200:]}")
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768


def recognize_speech(video_path: str, language: str | None, on_progress=lambda pct: None) -> dict:
    # Skipping silence keeps the model from making up words over music; word timing puts a line in the right scene
    raw_segs, info = load_speech_model().transcribe(decode_speech(video_path), language=language, vad_filter=True, word_timestamps=True)
    segments = []
    for s in raw_segs:
        if s.text.strip():
            segments.append({"start_ms": int(s.start * 1000), "end_ms": int(s.end * 1000), "text": s.text.strip()})
        on_progress(min(99, int(s.end / max(1, info.duration) * 100)))
    return {"mode": "faster-whisper", "language": info.language, "segments": segments}


def _run_transcribe_job(job_id: str, req: TranscribeRequest) -> None:
    def update(**values) -> None:
        with JOBS_LOCK:
            JOBS[job_id].update(values)

    update(status="running")
    try:
        result = recognize_speech(req.video_path, req.language, lambda pct: update(progress_pct=pct))
        update(status="completed", progress_pct=100, result=result)
    except Exception as exc:
        update(status="failed", error=f"Speech recognition failed: {exc}"[:400])


@app.post("/projects/{project_id}/transcribe")
def transcribe_audio(project_id: str, req: TranscribeRequest):
    if req.srt_path:
        require_file(req.srt_path, "Subtitle file")
        segments = parse_srt_segments(read_subtitle_text(Path(req.srt_path)))
        if not segments:
            raise HTTPException(status_code=400, detail="No subtitles were found in this file")
        return {
            "project_id": project_id,
            "mode": "srt-import",
            "language": req.language,
            "segments": segments,
        }

    require_file(req.video_path, "Video file")
    require_tools("ffmpeg", "ffprobe")
    if not has_module("faster_whisper"):
        raise HTTPException(
            status_code=503,
            detail="Speech recognition is not installed. Run `pip install faster-whisper`, or import an .srt file.",
        )
    if not has_stream(probe_media(req.video_path), "audio"):
        raise HTTPException(status_code=400, detail="The film has no sound")

    if req.async_job:
        job_id = f"job_{uuid.uuid4().hex[:10]}"
        with JOBS_LOCK:
            JOBS[job_id] = {
                "job_id": job_id, "project_id": project_id, "status": "queued", "progress_pct": 0,
                "error": None, "result": None, "created_at": time.time(),
            }
        threading.Thread(target=_run_transcribe_job, args=(job_id, req), daemon=True).start()
        return {"job_id": job_id, "status": "queued"}
    try:
        return {"project_id": project_id, **recognize_speech(req.video_path, req.language)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Speech recognition failed: {exc}") from exc


@app.post("/projects/{project_id}/narration")
def save_narration(project_id: str, req: NarrationRequest):
    """Store synthesized speech on disk so an export can mix it in."""
    require_tools("ffprobe")
    try:
        audio = base64.b64decode(req.audio_data_url.split(",", 1)[1], validate=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid audio data") from exc
    target = projects_dir() / "narration" / f"{safe_project_id(project_id)}-{hashlib.sha256(audio).hexdigest()[:12]}.mp3"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(audio)
    try:
        probe = probe_media(str(target))
        if not has_stream(probe, "audio"):
            raise HTTPException(status_code=400, detail="The narration has no audio")
    except HTTPException:
        target.unlink()
        raise
    return {"audio_path": str(target), "duration_ms": media_duration_ms(probe)}


def _build_narration_track(project_id: str, clips: list[ClipSegment]) -> Path:
    """Put the narration of every clip on one track, each where its clip starts in the finished film."""
    rate = 48000
    target = projects_dir() / "narration" / f"{safe_project_id(project_id)}-track-{uuid.uuid4().hex[:12]}.wav"
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        with wave.open(str(target), "wb") as track:
            track.setnchannels(1)
            track.setsampwidth(2)
            track.setframerate(rate)
            clip_start_ms = written = 0
            for clip in clips:
                if clip.narration_path:
                    # Recordings end in up to a second of silence, which would hold up the next scene
                    proc = subprocess.run(
                        ["ffmpeg", "-v", "error", "-i", clip.narration_path, "-vn"]
                        + ["-af", "areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"]
                        + ["-f", "s16le", "-ac", "1", "-ar", str(rate), "-"],
                        capture_output=True,
                    )
                    if proc.returncode != 0:
                        raise HTTPException(status_code=400, detail="A narration file could not be read")
                    # A narration longer than its clip delays the next one; two voices never talk at once
                    gap = max(0, clip_start_ms * rate // 1000 - written)
                    track.writeframes(bytes(2 * gap))
                    track.writeframes(proc.stdout)
                    written += gap + len(proc.stdout) // 2
                clip_start_ms += clip.end_ms - clip.start_ms
    except BaseException:
        target.unlink(missing_ok=True)
        raise
    return target


def _build_export_cmd(req: ExportRequest, source_has_audio: bool) -> tuple[list[str], int, str]:
    width, height = {"720p": (1280, 720), "1080p": (1920, 1080), "4k": (3840, 2160)}[req.resolution]
    encoder = "libx264"
    if req.prefer_hwaccel:
        encoder = next(iter(detect_hw_encoders()), encoder)

    total_ms = sum(c.end_ms - c.start_ms for c in req.clips)
    filters = []
    concat_inputs = ""
    for i, clip in enumerate(req.clips):
        span = f"start={clip.start_ms / 1000}:end={clip.end_ms / 1000}"
        filters.append(
            f"[0:v:0]trim={span},setpts=PTS-STARTPTS,"
            f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p[v{i}]"
        )
        concat_inputs += f"[v{i}]"
        if source_has_audio:
            # Cut with the picture; otherwise the sound of skipped scenes would play over later ones
            filters.append(f"[0:a:0]atrim={span},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo[a{i}]")
            concat_inputs += f"[a{i}]"
    streams = f"v=1:a={int(source_has_audio)}[outv]" + ("[film]" if source_has_audio else "")
    filters.append(f"{concat_inputs}concat=n={len(req.clips)}:{streams}")

    cmd = ["ffmpeg", "-y", "-v", "error", "-i", req.source_path]
    audio_out = "[film]" if source_has_audio else None
    if req.audio_path:
        cmd += ["-i", req.audio_path]
        # Padded with silence, so a narration shorter than the film does not cut the last scenes off
        filters.append(f"[1:a:0]aresample=48000,aformat=channel_layouts=stereo,volume={req.narration_volume:.2f},apad[voice]")
        audio_out = "[voice]"
        if source_has_audio:
            filters.append(f"[film]volume={0.22 if req.audio_ducking else 1.0}[bed]")
            filters.append("[bed][voice]amix=inputs=2:duration=first:normalize=0[mix]")
            audio_out = "[mix]"

    cmd += ["-filter_complex", ";".join(filters), "-map", "[outv]"]
    if audio_out:
        cmd += ["-map", audio_out, "-c:a", "aac", "-b:a", "192k"]
    cmd += ["-c:v", encoder]
    if encoder == "libx264":
        cmd += ["-preset", "veryfast", "-crf", "22"]
    cmd += ["-t", f"{total_ms / 1000:.3f}", "-progress", "pipe:1", "-nostats", str(export_target(req.output_path))]
    return cmd, total_ms, encoder


def _run_export_job(job_id: str, cmd: list[str], total_ms: int, encoder: str, track: Path | None = None) -> None:
    with JOBS_LOCK:
        JOBS[job_id]["status"] = "running"
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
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
            else:
                JOBS[job_id]["status"] = "failed"
                JOBS[job_id]["error"] = (stderr_text or "")[-400:]
    except Exception as exc:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "failed"
            JOBS[job_id]["error"] = str(exc)
    finally:
        if track:
            track.unlink(missing_ok=True)


@app.post("/projects/{project_id}/export")
def export_timeline(project_id: str, req: ExportRequest):
    require_tools("ffmpeg", "ffprobe")
    require_file(req.source_path, "Source video")
    for path in [req.audio_path, *(c.narration_path for c in req.clips)]:
        if path:
            require_file(path, "Narration audio")
    target = export_target(req.output_path)
    if target.resolve() == Path(req.source_path).resolve():
        raise HTTPException(status_code=400, detail="Output path must differ from the source video")
    probe = probe_media(req.source_path)
    if not has_stream(probe, "video"):
        raise HTTPException(status_code=400, detail="The source has no video stream")
    if any(c.start_ms >= media_duration_ms(probe) for c in req.clips):
        raise HTTPException(status_code=400, detail="A selected scene starts after the end of the source video")
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise HTTPException(status_code=400, detail=f"Cannot create the output folder: {exc}") from exc
    track = None
    if any(c.narration_path for c in req.clips):
        track = _build_narration_track(project_id, req.clips)
        req = req.model_copy(update={"audio_path": str(track)})
    cmd, total_ms, encoder = _build_export_cmd(req, has_stream(probe, "audio"))

    if req.async_job:
        job_id = f"job_{uuid.uuid4().hex[:10]}"
        with JOBS_LOCK:
            JOBS[job_id] = {
                "job_id": job_id,
                "project_id": project_id,
                "status": "queued",
                "progress_pct": 0,
                "output_path": str(target),
                "clips_rendered": len(req.clips),
                "resolution": req.resolution,
                "encoder": encoder,
                "error": None,
                "created_at": time.time(),
            }
        thread = threading.Thread(target=_run_export_job, args=(job_id, cmd, total_ms, encoder, track), daemon=True)
        thread.start()
        return {"job_id": job_id, "status": "queued", "stream_url": f"/jobs/{job_id}/stream"}

    try:
        proc = run_tool(cmd)
    finally:
        if track:
            track.unlink(missing_ok=True)
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"FFmpeg export failed: {proc.stderr[-400:]}")
    return {
        "project_id": project_id,
        "output_path": str(target),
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
