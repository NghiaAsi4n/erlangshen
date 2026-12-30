# Start all Erlang Shen microservices + Local Engine + Web dev server in background jobs
$root = "C:\Users\Innotech\repos\erlang-shen"
Set-Location $root

Write-Output "Starting Erlang Shen Microservices Stack..."
$env:AUTH_DATA_FILE = "$root\.data\auth.json"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/auth-service/dist/index.js"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/license-service/dist/index.js"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/catalog-service/dist/index.js"
Start-Process -NoNewWindow -FilePath "node" -ArgumentList "services/api-gateway/dist/index.js"
Start-Process -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","services/ai-gateway-service","--host","127.0.0.1","--port","8084"
Start-Process -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","apps/local-engine","--host","127.0.0.1","--port","18920"
Write-Output "All backend services launched:"
Write-Output "  API Gateway  : http://localhost:8080/health"
Write-Output "  Auth Service : http://localhost:8081/health"
Write-Output "  License Svc  : http://localhost:8082/health"
Write-Output "  Catalog Svc  : http://localhost:8083/health"
Write-Output "  AI Gateway   : http://localhost:8084/health"
Write-Output "  Local Engine : http://127.0.0.1:18920/health"
