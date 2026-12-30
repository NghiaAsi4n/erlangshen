from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_local_engine_health_and_scenes():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["service"] == "erlang-shen-local-engine"

    sc = client.post(
        "/projects/prj_01/scenes",
        json={"video_path": "demo.mp4", "threshold": 0.3},
    )
    assert sc.status_code == 200
    assert len(sc.json()["scenes"]) == 3
