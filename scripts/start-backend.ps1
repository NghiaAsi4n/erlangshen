# Start all Erlang Shen microservices + Local Engine
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Output "Starting Erlang Shen Microservices Stack..."
# Keys such as GOOGLE_CLIENT_ID and GEMINI_API_KEY come from .env; empty values are skipped
if (Test-Path .env) {
  foreach ($line in Get-Content .env -Encoding UTF8) {
    if ($line -match '^\s*([A-Za-z_]\w*)=(.*)$' -and $Matches[2].Trim()) {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim().Trim('"'))
    }
  }
}
$env:NODE_ENV = "development" # local only: public dev accounts exist
$env:DEV_DATA_DIR = "$root\.data\postgres" # embedded PostgreSQL; ignored when DATABASE_URL is set
$env:PORT = "8081"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/auth-service/dist/index.js"
$env:PORT = "8082"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/license-service/dist/index.js"
$env:PORT = "8083"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/catalog-service/dist/index.js"
$env:PORT = "8080"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/api-gateway/dist/index.js"
$env:LICENSE_SERVICE_URL = "http://127.0.0.1:8082"
Start-Process -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","services/ai-gateway-service","--host","127.0.0.1","--port","8084"
Start-Process -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","apps/local-engine","--host","127.0.0.1","--port","18920"
Write-Output "All backend services launched:"
Write-Output "  API Gateway  : http://localhost:8080/health"
Write-Output "  Auth Service : http://localhost:8081/health"
Write-Output "  License Svc  : http://localhost:8082/health"
Write-Output "  Catalog Svc  : http://localhost:8083/health"
Write-Output "  AI Gateway   : http://localhost:8084/health"
Write-Output "  Local Engine : http://127.0.0.1:18920/health"
