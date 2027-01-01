import json
from pathlib import Path
from app.main import (
    EsProjectPayload,
    ExportRequest,
    SceneRequest,
    TranscribeRequest,
    YouTubeIngestRequest,
    compute_manifest_checksum,
    delete_esproj,
    detect_scenes,
    export_timeline,
    get_esproj,
    health,
    ingest_youtube,
    is_valid_youtube_url,
    list_esproj,
    parse_srt_segments,
    save_esproj,
    transcribe_audio,
)
import pytest
from fastapi import HTTPException


def test_local_engine_health():
    data = health()
    assert data["service"] == "erlang-shen-local-engine"
    assert "hw_encoders" in data
    assert "yt_dlp_available" in data


def test_srt_parser_and_transcribe_import(tmp_path: Path):
    srt = "1\n00:00:01,500 --> 00:00:04,200\nXin chao\n\n2\n00:00:05,000 --> 00:00:08,000\nCanh hai\n"
    segs = parse_srt_segments(srt)
    assert len(segs) == 2
    assert segs[0]["start_ms"] == 1500
    assert segs[1]["text"] == "Canh hai"

    srt_file = tmp_path / "test.srt"
    srt_file.write_text(srt, encoding="utf-8")
    res = transcribe_audio("prj_01", TranscribeRequest(video_path="missing.mp4", srt_path=str(srt_file)))
    assert res["mode"] == "srt-import"
    assert len(res["segments"]) == 2


def test_youtube_url_validation():
    assert is_valid_youtube_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    assert is_valid_youtube_url("https://youtu.be/dQw4w9WgXcQ")
    assert not is_valid_youtube_url("https://example.com/not-youtube")
    with pytest.raises(HTTPException) as exc:
        ingest_youtube(YouTubeIngestRequest(url="https://example.com/bad"))
    assert exc.value.status_code == 400


def test_esproj_crud_and_checksum(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("ERLANGSHEN_PROJECTS_DIR", str(tmp_path))
    saved = save_esproj(EsProjectPayload(id="prj_demo", title="Demo Cut", video_path="D:/raw.mp4"))
    manifest = saved["manifest"]
    assert manifest["schema_version"] == "1.0.0"
    assert manifest["checksum"] == compute_manifest_checksum(manifest)

    listed = list_esproj()
    assert len(listed["items"]) == 1

    fetched = get_esproj("prj_demo")
    assert fetched["manifest"]["title"] == "Demo Cut"

    deleted = delete_esproj("prj_demo")
    assert deleted["deleted"] is True


def test_export_missing_source_raises_404():
    with pytest.raises(HTTPException) as exc:
        export_timeline(
            "prj_01",
            ExportRequest(
                source_path="Z:/does_not_exist_12345.mp4",
                output_path="out.mp4",
                clips=[{"start_ms": 0, "end_ms": 2000}],
            ),
        )
    assert exc.value.status_code in (404, 503)


def test_missing_input_is_an_error_not_sample_data():
    for call in (
        lambda: detect_scenes("prj_01", SceneRequest(video_path="missing.mp4")),
        lambda: transcribe_audio("prj_01", TranscribeRequest(video_path="missing.mp4")),
    ):
        with pytest.raises(HTTPException) as exc:
            call()
        assert exc.value.status_code in (404, 503)


@pytest.mark.parametrize("encoding", ["utf-8-sig", "utf-16", "cp1258"])
def test_srt_import_reads_common_vietnamese_encodings(tmp_path: Path, encoding):
    srt_file = tmp_path / "phim.srt"
    srt_file.write_bytes("1\n00:00:01,000 --> 00:00:02,000\nĐêm đó\n".encode(encoding))
    res = transcribe_audio("prj", TranscribeRequest(video_path="", srt_path=str(srt_file)))
    assert res["segments"] == [{"start_ms": 1000, "end_ms": 2000, "text": "Đêm đó"}]


def test_webvtt_without_hours_and_with_styling():
    vtt = "WEBVTT\n\n00:01.500 --> 00:04.000 align:start\n<i>Xin chào</i>\n"
    assert parse_srt_segments(vtt) == [{"start_ms": 1500, "end_ms": 4000, "text": "Xin chào"}]


def test_file_without_subtitles_is_an_error(tmp_path: Path):
    srt_file = tmp_path / "notes.srt"
    srt_file.write_text("just some notes", encoding="utf-8")
    with pytest.raises(HTTPException) as exc:
        transcribe_audio("prj", TranscribeRequest(video_path="", srt_path=str(srt_file)))
    assert exc.value.status_code == 400
