from app.main import (
    ScriptGenerateRequest,
    VoiceSynthesizeRequest,
    generate_script,
    health,
    list_presets,
    list_voices,
    synthesize_voice,
)


def test_ai_gateway_script_voice_and_presets():
    h = health()
    assert h["service"] == "ai-gateway-service"
    assert "gemini" in h["providers_configured"]
    assert "edge_tts" in h["providers_configured"]

    presets = list_presets()
    assert len(presets["items"]) >= 4

    voices = list_voices()
    assert any(v["provider"] == "vbee" for v in voices["items"])
    assert any(v["provider"] == "edge-tts" for v in voices["items"])

    s = generate_script(ScriptGenerateRequest(project_title="Erlang Shen Demo", language="vi", tone="cinematic"))
    assert len(s.lines) == 3
    assert s.credits_used >= 5

    v = synthesize_voice(VoiceSynthesizeRequest(text="Xin chào từ Erlang Shen Studio", provider="vbee"))
    assert v["status"] == "ready"
