import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Erlang Shen Local Media & ASR Engine", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def has_binary(name: str) -> bool:
    return shutil.which(name) is not None


class IngestRequest(BaseModel):
    video_path: str


class SceneRequest(BaseModel):
    video_path: str
    threshold: float = Field(default=0.3, ge=0.05, le=0.95)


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


def parse_showinfo_pts_ms(stderr_text: str) -> list[int]:
    pts_list: list[int] = []
    for match in re.finditer(r"pts_time:(\d+(?:\.\d+)?)", stderr_text):
        pts_list.append(int(float(match.group(1)) * 1000))
    return sorted(set(pts_list))


@app.get("/health")
def health():
    return {
        "service": "erlang-shen-local-engine",
        "status": "ok",
        "ffmpeg_available": has_binary("ffmpeg"),
        "ffprobe_available": has_binary("ffprobe"),
        "cwd": os.getcwd(),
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
    return {"path": str(path), "probe": json.loads(proc.stdout)}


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
        return {"project_id": project_id, "mode": "srt-import", "language": req.language, "text": raw[:4000]}
    return {
        "project_id": project_id,
        "mode": "local-asr-stub",
        "language": req.language,
        "segments": [
            {"start_ms": 0, "end_ms": 11500, "text": "Khung hình mở đầu giới thiệu bối cảnh chính."},
            {"start_ms": 11500, "end_ms": 26400, "text": "Nhân vật bước vào cao trào đối đầu."},
        ],
    }


@app.post("/projects/{project_id}/export")
def export_timeline(project_id: str, req: ExportRequest):
    if not has_binary("ffmpeg"):
        raise HTTPException(
            status_code=503,
            detail="FFmpeg is not installed on this machine. Run `winget install Gyan.FFmpeg` to enable local export.",
        )
    if not Path(req.source_path).exists():
        raise HTTPException(status_code=404, detail=f"Source video not found: {req.source_path}")

    filters = []
    concat_inputs = []
    for i, clip in enumerate(req.clips):
        s = clip.start_ms / 1000.0
        e = clip.end_ms / 1000.0
        filters.append(f"[0:v]trim=start={s}:end={e},setpts=PTS-STARTPTS[v{i}]")
        concat_inputs.append(f"[v{i}]")
    filters.append(f"{''.join(concat_inputs)}concat=n={len(req.clips)}:v=1:a=0[outv]")

    cmd = ["ffmpeg", "-y", "-i", req.source_path]
    if req.audio_path and Path(req.audio_path).exists():
        cmd += ["-i", req.audio_path]
    cmd += ["-filter_complex", ";".join(filters), "-map", "[outv]"]
    if req.audio_path and Path(req.audio_path).exists():
        cmd += ["-map", "1:a", "-shortest"]
    cmd.append(req.output_path)

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"FFmpeg export failed: {proc.stderr[-400:]}")
    return {"project_id": project_id, "output_path": req.output_path, "clips_rendered": len(req.clips)}
