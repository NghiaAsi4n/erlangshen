import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app import main

AUTH = {"x-engine-token": main.ENGINE_TOKEN}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("ERLANGSHEN_PROJECTS_DIR", str(tmp_path))
    return TestClient(main.app, base_url="http://127.0.0.1:18920")


def test_only_health_is_open(client):
    health = client.get("/health")
    assert health.status_code == 200
    assert "cwd" not in health.json() and "projects_dir" not in health.json()
    assert client.get("/esproj").status_code == 401
    assert client.get("/esproj", headers={"x-engine-token": "wrong"}).status_code == 401
    assert client.get("/esproj", headers=AUTH).status_code == 200


def test_cors_allows_desktop_only(client):
    preflight = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,x-engine-token"}
    ok = client.options("/esproj", headers={"Origin": "http://tauri.localhost", **preflight})
    assert ok.status_code == 200
    assert ok.headers["access-control-allow-origin"] == "http://tauri.localhost"
    bad = client.options("/esproj", headers={"Origin": "https://evil.example", **preflight})
    assert "access-control-allow-origin" not in bad.headers


def test_rebound_host_is_rejected(client):
    assert client.get("/health", headers={"Host": "evil.example"}).status_code == 400


@pytest.mark.parametrize("path", ["-y", "https://evil.example/a.mp4", "file:a.mp4", "C:/Users/me/.bashrc", "notes.txt"])
def test_export_rejects_unsafe_output(path):
    with pytest.raises(ValidationError):
        main.ExportRequest(source_path="in.mp4", output_path=path, clips=[{"start_ms": 0, "end_ms": 1}])


@pytest.mark.parametrize("path", ["C:/Videos/a.mp4", "D:\\out\\b.MOV", "/home/me/c.mkv", "final.mp4"])
def test_export_accepts_plain_video_paths(path):
    assert main.ExportRequest(source_path="in.mp4", output_path=path, clips=[{"start_ms": 0, "end_ms": 1}])


def test_token_file_is_created_once(tmp_path, monkeypatch):
    monkeypatch.delenv("ERLANGSHEN_ENGINE_TOKEN")
    monkeypatch.setenv("APPDATA", str(tmp_path))
    first = main.load_engine_token()
    assert len(first) >= 32
    assert main.load_engine_token() == first
