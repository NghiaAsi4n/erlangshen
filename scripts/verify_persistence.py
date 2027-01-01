"""Signs in to the running Compose stack, recreates every container and checks that nothing was lost.

Uses the first admin, so ADMIN_EMAIL and ADMIN_PASSWORD must be set in .env.
Usage, from the repository root: docker compose up -d --wait && python scripts/verify_persistence.py
"""
import json
import secrets
import subprocess
import urllib.error
import urllib.request


def compose(*args: str) -> str:
    return subprocess.run(["docker", "compose", *args], check=True, capture_output=True, text=True).stdout.strip()


# Asked from Compose, because the host port can be changed in .env
API = f"http://{compose('port', 'api-gateway', '8080')}/api/v1"


def call(url: str, body: dict | None = None, token: str = "") -> dict:
    headers = {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}
    request = urllib.request.Request(url, json.dumps(body).encode() if body else None, headers)
    try:
        with urllib.request.urlopen(request, timeout=15) as res:
            return json.load(res)
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"{url} answered {exc.code}: {exc.read().decode()}") from exc


env = dict(line.split("=", 1) for line in compose("exec", "-T", "auth-service", "env").splitlines() if "=" in line)
if env.get("NODE_ENV") == "development":
    raise SystemExit("The stack runs in development mode; this check needs production mode")
if not env.get("ADMIN_EMAIL") or not env.get("ADMIN_PASSWORD"):
    raise SystemExit("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before the first start")
account = {"email": env["ADMIN_EMAIL"], "password": env["ADMIN_PASSWORD"]}

subject = f"Persistence check {secrets.token_hex(4)}"
ticket = {"category": "bug", "subject": subject, "message": "Must survive a restart"}
call(f"{API}/feedback", ticket, call(f"{API}/auth/login", account)["access_token"])
print("signed in and sent feedback")

compose("up", "-d", "--force-recreate", "--wait")
print("recreated every container")

token = call(f"{API}/auth/login", account)["access_token"]
if subject not in [f["subject"] for f in call(f"{API}/feedback/mine", token=token)["items"]]:
    raise SystemExit("The feedback was lost")
print("OK: account and feedback are still there")
