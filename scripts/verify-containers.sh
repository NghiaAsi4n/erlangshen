#!/usr/bin/env bash
# Builds the Compose stack, starts it in production mode and checks that it is healthy, closed by
# default, persistent and free of fixable critical vulnerabilities. For CI: it writes throwaway secrets
# to .env and deletes the stack with its data afterwards, so it refuses to run where .env exists.
set -euo pipefail
cd "$(dirname "$0")/.."

# Its own project name, so that the clean-up can never delete the volumes of a real stack
export COMPOSE_PROJECT_NAME=erlangshen-verify
TRIVY_IMAGE=aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36

fail() { echo "ERROR: $*" >&2; exit 1; }

[ ! -e .env ] || fail ".env exists. Run this in a fresh clone."
work=$(mktemp -d)

cleanup() {
  status=$?
  if [ "$status" != 0 ]; then docker compose logs --no-color --tail 100 || true; fi
  docker compose down --volumes --remove-orphans || true
  rm -rf .env "$work"
  exit "$status"
}
trap cleanup EXIT

for name in POSTGRES_PASSWORD AUTH_DB_PASSWORD LICENSE_DB_PASSWORD CATALOG_DB_PASSWORD JWT_SECRET INTERNAL_SERVICE_SECRET ADMIN_PASSWORD; do
  echo "$name=$(openssl rand -hex 32)" >> .env
done
echo "ADMIN_EMAIL=admin@example.com" >> .env

echo "== Build and start"
docker compose --progress plain build --quiet
docker compose up -d

echo "== Health through the gateway"
healthy=
for _ in $(seq 30); do
  if curl -fsS http://127.0.0.1:8080/health > "$work/health.json" &&
    jq -e '.upstreams | length == 4 and all(. == "ok")' "$work/health.json"; then
    healthy=1
    break
  fi
  sleep 2
done
[ -n "$healthy" ] || fail "Stack did not become healthy: $(cat "$work/health.json")"

echo "== Closed by default"
expect() {
  local want=$1 code
  shift
  code=$(curl -s -o /dev/null -w '%{http_code}' "$@") || true
  [ "$code" = "$want" ] || fail "Expected $want, got $code: $*"
}
expect 403 -H 'x-user-id: attacker' -H 'x-user-role: admin' http://127.0.0.1:8080/api/v1/admin/devices
expect 404 -X POST http://127.0.0.1:8080/api/v1/internal/quota/consume
for port in 8081 8082 8083 8084; do expect 000 "http://127.0.0.1:$port/health"; done
for service in auth-service license-service catalog-service api-gateway ai-gateway-service; do
  uid=$(docker compose exec -T "$service" id -u)
  [ "$uid" != 0 ] || fail "$service runs as root"
done

echo "== Accounts survive recreating every container"
python3 scripts/verify_persistence.py

echo "== Critical vulnerabilities"
images=$(docker compose config --images | grep -vE '^postgres:')
for image in $images; do
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache "$TRIVY_IMAGE" \
    image --scanners vuln --severity CRITICAL --ignore-unfixed --no-progress --quiet --format json "$image" > "$work/report.json"
  jq -r --arg image "$image" '.Results[]? | .Target as $target | .Vulnerabilities[]?
    | "\($image): \(.VulnerabilityID) \(.PkgName) \(.InstalledVersion) -> \(.FixedVersion) (\($target))"' \
    "$work/report.json" | tee -a "$work/findings.txt"
done
[ ! -s "$work/findings.txt" ] || fail "Fixable critical vulnerabilities found"
echo "All container checks passed"
