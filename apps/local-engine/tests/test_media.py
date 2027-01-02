"""Runs real FFmpeg on a small generated film: 2 s red, 2 s lime, 2 s blue, with a tone per scene."""
import base64
import re
import shutil
import subprocess
import time
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app import main
from app.main import (
    ExportRequest,
    NarrationRequest,
    SceneRequest,
    TranscribeRequest,
    detect_scenes,
    export_timeline,
    get_job,
    has_stream,
    media_duration_ms,
    probe_media,
    save_narration,
    transcribe_audio,
)

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="FFmpeg is not installed")
TONES = {"red": 300, "lime": 1000, "blue": 3000}
VOICE_HZ = 6000


def ffmpeg(*args: str) -> bytes:
    return subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True, capture_output=True).stdout


@pytest.fixture(scope="module")
def media(tmp_path_factory) -> Path:
    root = tmp_path_factory.mktemp("phim có dấu")
    inputs, labels = [], ""
    for i, (color, hz) in enumerate(TONES.items()):
        inputs += ["-f", "lavfi", "-i", f"color={color}:size=320x180:rate=25:duration=2"]
        inputs += ["-f", "lavfi", "-i", f"sine=frequency={hz}:duration=2"]
        labels += f"[{2 * i}:v][{2 * i + 1}:a]"
    film = str(root / "film.mp4")
    ffmpeg(*inputs, "-filter_complex", f"{labels}concat=n=3:v=1:a=1[v][a]", "-map", "[v]", "-map", "[a]", film)
    ffmpeg("-i", film, "-t", "1.5", str(root / "single.mp4"))
    ffmpeg("-i", film, "-an", "-c:v", "copy", str(root / "silent.mp4"))
    ffmpeg("-f", "lavfi", "-i", f"sine=frequency={VOICE_HZ}:duration=1", str(root / "voice.mp3"))
    return root


@pytest.fixture(autouse=True)
def projects(tmp_path, monkeypatch) -> Path:
    monkeypatch.setenv("ERLANGSHEN_PROJECTS_DIR", str(tmp_path))
    return tmp_path


def loudness(path: str, hz: int, start: float, length: float = 0.8) -> float:
    """Mean volume in dB around one frequency, to tell which tone is playing."""
    log = subprocess.run(
        ["ffmpeg", "-hide_banner", "-ss", str(start), "-t", str(length), "-i", path]
        + ["-af", f"bandpass=f={hz}:width_type=q:w=8,bandpass=f={hz}:width_type=q:w=8,volumedetect", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", check=True,
    ).stderr
    return float(re.search(r"mean_volume: (-?[\d.]+|-inf) dB", log).group(1))


def color_at(path: str, second: float) -> str:
    rgb = ffmpeg("-ss", str(second), "-i", path, "-frames:v", "1", "-vf", "crop=8:8,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-")
    return ("red", "lime", "blue")[max(range(3), key=lambda i: rgb[i])]


def export(media: Path, clips, source="film.mp4", **options) -> str:
    request = ExportRequest(
        source_path=str(media / source), output_path="out.mp4", resolution="720p", prefer_hwaccel=False,
        clips=[dict(zip(("start_ms", "end_ms", "narration_path"), clip)) for clip in clips], **options,
    )
    return export_timeline("prj", request)["output_path"]


def test_every_scene_is_found_including_the_last(media):
    result = detect_scenes("prj", SceneRequest(video_path=str(media / "film.mp4"), threshold=0.2))
    bounds = [(s["start_ms"], s["end_ms"]) for s in result["scenes"]]
    assert [(round(a / 1000), round(b / 1000)) for a, b in bounds] == [(0, 2), (2, 4), (4, 6)]


def test_video_without_cuts_is_one_scene(media):
    result = detect_scenes("prj", SceneRequest(video_path=str(media / "single.mp4"), threshold=0.2))
    assert [(s["start_ms"], s["end_ms"]) for s in result["scenes"]] == [(0, result["duration_ms"])]


def test_export_keeps_the_sound_of_the_selected_scenes(media, projects):
    out = export(media, [(4000, 6000), (0, 2000)])  # blue, then red; lime is left out
    assert Path(out).parent == projects / "exports"
    assert abs(media_duration_ms(probe_media(out)) - 4000) < 150
    assert [color_at(out, 1), color_at(out, 3)] == ["blue", "red"]
    assert loudness(out, TONES["blue"], 0.5) > loudness(out, TONES["red"], 0.5) + 20
    assert loudness(out, TONES["red"], 2.5) > loudness(out, TONES["blue"], 2.5) + 20


def test_short_narration_does_not_cut_the_film(media):
    data = base64.b64encode((media / "voice.mp3").read_bytes()).decode()
    saved = save_narration("prj", NarrationRequest(audio_data_url=f"data:audio/mpeg;base64,{data}"))
    out = export(media, [(0, 6000)], audio_path=saved["audio_path"])
    assert abs(media_duration_ms(probe_media(out)) - 6000) < 150
    assert color_at(out, 5) == "blue"
    assert loudness(out, VOICE_HZ, 0.1) > loudness(out, VOICE_HZ, 5) + 20
    # The film is ducked under the voice, but still audible
    ducked = loudness(out, TONES["blue"], 5)
    assert -60 < ducked < loudness(export(media, [(0, 6000)]), TONES["blue"], 5) - 8


def test_each_narration_starts_with_its_scene(media, projects):
    voice = str(media / "voice.mp3")  # 1 s long
    out = export(media, [(0, 2000), (2000, 4000, voice), (4000, 6000, voice)])
    spoken = [loudness(out, VOICE_HZ, at, 0.7) for at in (2.1, 4.1)]
    silent = [loudness(out, VOICE_HZ, at, 0.7) for at in (0.1, 1.2, 3.2, 5.2)]
    assert min(spoken) > max(silent) + 20
    assert abs(media_duration_ms(probe_media(out)) - 6000) < 150
    # The track is only needed while exporting
    assert not list((projects / "narration").iterdir())


def test_long_narration_delays_the_next_one_instead_of_talking_over_it(media):
    voice = str(media / "voice.mp3")
    out = export(media, [(0, 500, voice), (2000, 5000, voice)], source="silent.mp4")
    assert loudness(out, VOICE_HZ, 1.1, 0.7) > loudness(out, VOICE_HZ, 2.3, 0.7) + 20


def test_silent_source_exports_with_and_without_narration(media):
    assert not has_stream(probe_media(export(media, [(0, 2000)], source="silent.mp4")), "audio")
    out = export(media, [(0, 3000)], source="silent.mp4", audio_path=str(media / "voice.mp3"))
    assert abs(media_duration_ms(probe_media(out)) - 3000) < 150
    assert loudness(out, VOICE_HZ, 0.1) > -40


def test_bad_media_is_rejected(media, projects):
    with pytest.raises(HTTPException) as exc:
        save_narration("prj", NarrationRequest(audio_data_url="data:audio/mpeg;base64,bm90IGF1ZGlv"))
    assert exc.value.status_code == 400
    assert not list((projects / "narration").iterdir())
    for clips, options in [([(9000, 9500)], {}), ([(0, 1000)], {"audio_path": "missing.mp3"}), ([(0, 1000, "missing.mp3")], {})]:
        with pytest.raises(HTTPException) as exc:
            export(media, clips, **options)
        assert exc.value.status_code in (400, 404)


class FakeSpeechModel:
    """Stands in for the real model, which is a large download."""

    def __init__(self, error: Exception | None = None):
        self.error = error

    def transcribe(self, samples, **options):
        assert abs(len(samples) / 16000 - 6) < 0.2 and abs(samples).max() > 0.05
        if self.error:
            raise self.error
        parts = [SimpleNamespace(start=0.5, end=1.5, text=" Xin chào "), SimpleNamespace(start=2, end=3, text="  ")]
        return iter(parts), SimpleNamespace(language="vi", duration=6.0)


def wait_for(job_id: str) -> dict:
    deadline = time.monotonic() + 10
    while (job := get_job(job_id))["status"] in ("queued", "running") and time.monotonic() < deadline:
        time.sleep(0.02)
    return job


def test_speech_recognition_reports_through_a_job(media, monkeypatch):
    monkeypatch.setattr(main, "has_module", lambda name: True)
    request = TranscribeRequest(video_path=str(media / "film.mp4"), async_job=True)
    monkeypatch.setattr(main, "load_speech_model", FakeSpeechModel)
    job = wait_for(transcribe_audio("prj", request)["job_id"])
    assert (job["status"], job["progress_pct"]) == ("completed", 100)
    assert job["result"]["segments"] == [{"start_ms": 500, "end_ms": 1500, "text": "Xin chào"}]

    monkeypatch.setattr(main, "load_speech_model", lambda: FakeSpeechModel(RuntimeError("no model")))
    job = wait_for(transcribe_audio("prj", request)["job_id"])
    assert job["status"] == "failed" and "no model" in job["error"]


def test_silent_film_cannot_be_transcribed(media, monkeypatch):
    monkeypatch.setattr(main, "has_module", lambda name: True)
    with pytest.raises(HTTPException) as exc:
        transcribe_audio("prj", TranscribeRequest(video_path=str(media / "silent.mp4")))
    assert exc.value.status_code == 400
