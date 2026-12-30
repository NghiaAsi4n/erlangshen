from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_ai_gateway_script_and_voice():
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["service"] == "ai-gateway-service"

    s = client.post(
        "/ai/script/generate",
        json={"project_title": "Erlang Shen Demo", "language": "vi", "tone": "cinematic"},
    )
    assert s.status_code == 200
    data = s.json()
    assert len(data["lines"]) == 3
    assert data["credits_used"] >= 5

    v = client.post("/ai/voice/synthesize", json={"text": "Xin chào từ Erlang Shen Studio", "provider": "vbee"})
    assert v.status_code == 200
    assert v.json()["status"] == "ready"
