"""Signs up through the running Compose stack, recreates every container and signs in again.

Reads the PIN from Mailpit, so it also proves that sign-up works in production mode.
Usage, from the repository root: docker compose up -d --wait && python scripts/verify_persistence.py
"""
import json
import re
import secrets
import subprocess
import time
import urllib.error
import urllib.request


def host_port(service: str, port: int) -> str:
    """Asks Compose, because the host ports can be changed in .env."""
    out = subprocess.run(["docker", "compose", "port", service, str(port)], check=True, capture_output=True, text=True)
    return out.stdout.strip()


API = f"http://{host_port('api-gateway', 8080)}/api/v1"
MAIL = f"http://{host_port('mailpit', 8025)}/api/v1"


def call(url: str, body: dict | None = None, token: str = "") -> dict:
    headers = {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}
    request = urllib.request.Request(url, json.dumps(body).encode() if body else None, headers)
    try:
        with urllib.request.urlopen(request, timeout=15) as res:
            return json.load(res)
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"{url} answered {exc.code}: {exc.read().decode()}") from exc


def emailed_pin(address: str) -> str:
    for _ in range(20):
        for message in call(f"{MAIL}/messages")["messages"]:
            if message["To"][0]["Address"] == address:
                return re.search(r"\b\d{6}\b", call(f"{MAIL}/message/{message['ID']}")["Text"])[0]
        time.sleep(0.5)
    raise SystemExit("The sign-up email did not arrive")


account = {"email": f"check-{secrets.token_hex(4)}@example.com", "password": secrets.token_urlsafe(16)}
started = call(f"{API}/auth/register/init", account)
if "dev_pin" in started:
    raise SystemExit("The stack runs in development mode; this check needs production mode")
created = call(f"{API}/auth/register/verify", {"email": account["email"], "pin": emailed_pin(account["email"])})
ticket = {"category": "bug", "subject": "Persistence check", "message": "Must survive a restart"}
call(f"{API}/feedback", ticket, created["access_token"])
print("signed up with the emailed PIN")

subprocess.run(["docker", "compose", "up", "-d", "--force-recreate", "--wait"], check=True, capture_output=True)
print("recreated every container")

token = call(f"{API}/auth/login", account)["access_token"]
if [f["subject"] for f in call(f"{API}/feedback/mine", token=token)["items"]] != [ticket["subject"]]:
    raise SystemExit("The feedback was lost")
if call(f"{API}/auth/entitlements", token=token)["plan"] != "free":
    raise SystemExit("Unexpected plan")
print("OK: account and feedback are still there")
