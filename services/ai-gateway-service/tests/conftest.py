import os

os.environ["NODE_ENV"] = "test"
os.environ.pop("LICENSE_SERVICE_URL", None)
for _key in ("GEMINI_API_KEY", "DEEPSEEK_API_KEY", "RELAY_API_KEY", "RELAY_BASE_URL", "RELAY_MODELS", "OPENAI_API_KEY", "VBEE_APP_ID", "VBEE_API_TOKEN"):
    os.environ.pop(_key, None)
