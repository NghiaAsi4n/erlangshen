import os

# Set before app.main is imported so tests never touch the real per-user token file
os.environ["ERLANGSHEN_ENGINE_TOKEN"] = "test-engine-token"
