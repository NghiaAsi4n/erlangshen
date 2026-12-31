$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$procs = @()
try {
  $env:PORT = "8081"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/auth-service/dist/index.js"
  $env:PORT = "8082"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/license-service/dist/index.js"
  $env:PORT = "8083"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/catalog-service/dist/index.js"
  $env:PORT = "8080"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/api-gateway/dist/index.js"
  $env:LICENSE_SERVICE_URL = "http://127.0.0.1:8082"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","services/ai-gateway-service","--host","127.0.0.1","--port","8084","--log-level","warning"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","apps/local-engine","--host","127.0.0.1","--port","18920","--log-level","warning"

  Start-Sleep -Seconds 4

  Write-Output "1) Gateway Healthcheck"
  $h = Invoke-RestMethod "http://127.0.0.1:8080/health"
  if ($h.upstreams.auth -ne "ok" -or $h.upstreams.license -ne "ok" -or $h.upstreams.catalog -ne "ok" -or $h.upstreams.ai -ne "ok") {
    throw "Upstream unhealthy: $($h | ConvertTo-Json -Compress)"
  }
  Write-Output "   OK: all 4 upstreams healthy"

  Write-Output "2) Public System & Releases"
  $sys = Invoke-RestMethod "http://127.0.0.1:8080/api/v1/public/system"
  if ($sys.site_name -ne "ERLANG SHEN") { throw "Unexpected site_name: $($sys.site_name)" }
  Write-Output "   OK: site_name=$($sys.site_name), latest=$($sys.latest_release.version)"

  Write-Output "3) Register 2-step PIN + Setup"
  $email = "e2e_$(Get-Random)@erlangshen.app"
  $init = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/register/init" -ContentType "application/json" -Body (@{ email = $email; password = "Password@123" } | ConvertTo-Json)
  $reg = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/register/verify" -ContentType "application/json" -Body (@{ email = $email; pin = $init.dev_pin } | ConvertTo-Json)
  $hdr = @{ Authorization = "Bearer $($reg.access_token)" }
  $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/setup" -Headers $hdr -ContentType "application/json" -Body (@{ user_name = "e2e_director"; workspace_mode = "personal" } | ConvertTo-Json)
  Write-Output "   OK: registered & setup completed for $email"

  Write-Output "4) Upgrade Plan + Desktop Auth Flow + HWID Registration"
  $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/subscription" -Headers $hdr -ContentType "application/json" -Body (@{ plan = "pro"; billing_cycle = "annual" } | ConvertTo-Json)
  $flow = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/desktop/flow" -ContentType "application/json" -Body (@{ device_name = "Legion E2E"; platform = "windows"; hwid = "es-hwid-e2e-99999" } | ConvertTo-Json)
  $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/desktop/authorize" -Headers $hdr -ContentType "application/json" -Body (@{ flow_id = $flow.flow_id; approve = $true } | ConvertTo-Json)
  $poll = Invoke-RestMethod "http://127.0.0.1:8080/api/v1/auth/desktop/flow/$($flow.flow_id)/status?poll_token=$($flow.poll_token)"
  if ($poll.status -ne "authorized" -or -not $poll.access_token) { throw "Desktop flow failed" }
  $desktopHdr = @{ Authorization = "Bearer $($poll.access_token)" }
  $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/devices/register" -Headers $desktopHdr -ContentType "application/json" -Body (@{ hwid = "es-hwid-e2e-99999"; device_name = "Legion E2E"; platform = "windows" } | ConvertTo-Json)
  $devs = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/auth/devices" -Headers $hdr
  if ($devs.active_count -ne 1) { throw "Expected 1 active device, got $($devs.active_count)" }
  Write-Output "   OK: desktop pairing + HWID device registered (active_count=1)"

  Write-Output "5) Cross-Service AI Script + Voice + Quota Deduction"
  $scriptRes = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/ai/script/generate" -Headers $hdr -ContentType "application/json" -Body (@{ project_title = "Erlang Shen E2E"; language = "vi"; tone = "cinematic" } | ConvertTo-Json)
  $voiceRes = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/ai/voice/synthesize" -Headers $hdr -ContentType "application/json" -Body (@{ text = $scriptRes.full_script; provider = "vbee" } | ConvertTo-Json)
  $subAfter = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/auth/subscription" -Headers $hdr
  if ($subAfter.subscription.used_quota_credits -le 0) { throw "Quota was not deducted across microservices!" }
  Write-Output "   OK: script ($($scriptRes.lines.Count) lines), voice ($($voiceRes.status)), quota deducted = $($subAfter.subscription.used_quota_credits)"

  Write-Output "6) VietQR Checkout + Roadmap + Contact + Presets"
  $ord = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/checkout/orders" -Headers $hdr -ContentType "application/json" -Body (@{ plan = "ultra"; billing_cycle = "monthly" } | ConvertTo-Json)
  $conf = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/checkout/orders/$($ord.order.id)/confirm" -Headers $hdr
  if ($conf.order.status -ne "paid" -or $conf.subscription.plan -ne "ultra") { throw "VietQR checkout failed" }
  $ent = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/auth/entitlements" -Headers $hdr
  if ($ent.entitlements.maxExportResolution -ne "4k") { throw "Expected 4k export entitlement for ultra" }
  $presets = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/ai/presets"
  if ($presets.items.Count -lt 4) { throw "Expected >=4 AI presets" }
  $rm = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/public/roadmap"
  $vote = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/public/roadmap/$($rm.items[0].id)/vote"
  if ($vote.item.votes -ne ($rm.items[0].votes + 1)) { throw "Roadmap vote failed" }
  $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/public/contact" -ContentType "application/json" -Body (@{ name = "E2E"; email = "e2e@erlangshen.app"; subject = "E2E Check"; message = "Testing contact inbox"; source = "contact" } | ConvertTo-Json)
  Write-Output "   OK: VietQR ($($conf.order.transfer_code) -> ultra 4k), presets=$($presets.items.Count), roadmap vote=$($vote.item.votes)"

  Write-Output "7) Admin Overview Aggregation + Local Engine .esproj"
  $adminLogin = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8080/api/v1/auth/login" -ContentType "application/json" -Body (@{ email = "admin@erlangshen.app"; password = "Admin@123456" } | ConvertTo-Json)
  $adminHdr = @{ Authorization = "Bearer $($adminLogin.access_token)" }
  $ov = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/admin/overview" -Headers $adminHdr
  $eng = Invoke-RestMethod "http://127.0.0.1:18920/health"
  $savedProj = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:18920/esproj" -ContentType "application/json" -Body (@{ id = "e2e_tmp_proj"; title = "E2E Film"; video_path = "D:/raw.mp4" } | ConvertTo-Json)
  $null = Invoke-RestMethod -Method Delete -Uri "http://127.0.0.1:18920/esproj/e2e_tmp_proj"
  if (-not $savedProj.manifest.checksum) { throw "Missing .esproj checksum" }
  Write-Output "   OK: admin overview (users=$($ov.total_users), devices=$($ov.total_devices), open_contacts=$($ov.contacts_open)), local-engine=$($eng.status) (ffmpeg=$($eng.ffmpeg_available), yt_dlp=$($eng.yt_dlp_available), enc=$($eng.recommended_encoder))"
  Write-Output "`n=== ALL E2E CHECKS PASSED ==="
} finally {
  foreach ($p in $procs) {
    if ($p -and -not $p.HasExited) {
      Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
