# Use -PortOffset (e.g. 10000) to test next to a stack that is already running
param([int]$PortOffset = 0)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$ports = @{ gateway = 8080; auth = 8081; license = 8082; catalog = 8083; ai = 8084; engine = 18920 }
foreach ($k in @($ports.Keys)) { $ports[$k] += $PortOffset }
# Without this check the suite would silently test whatever is already listening
$busy = @([System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $ports.Values -contains $_.Port })
if ($busy.Count -gt 0) { throw "Port(s) already in use: $(($busy.Port | Sort-Object -Unique) -join ', '). Stop that stack or pass -PortOffset." }
$gw = "http://127.0.0.1:$($ports.gateway)"
$engine = "http://127.0.0.1:$($ports.engine)"

$envNames = "NODE_ENV", "PORT", "HOST", "DATABASE_URL", "DEV_DATA_DIR", "GOOGLE_CLIENT_ID", "GEMINI_API_KEY", "DEEPSEEK_API_KEY", "THIRD_PARTY_API_KEY", "OPENAI_API_KEY", "VBEE_APP_ID", "ERLANGSHEN_PROJECTS_DIR", "JWT_SECRET", "INTERNAL_SERVICE_SECRET", "ERLANGSHEN_ENGINE_TOKEN",
  "AUTH_SERVICE_URL", "LICENSE_SERVICE_URL", "CATALOG_SERVICE_URL", "AI_GATEWAY_URL"
$savedEnv = @{}
foreach ($n in $envNames) { $savedEnv[$n] = [Environment]::GetEnvironmentVariable($n) }
$env:NODE_ENV = "development"
$env:HOST = $null
# Embedded in-memory database, no Google and no AI providers: the suite needs nothing but this repository
foreach ($n in "DATABASE_URL", "DEV_DATA_DIR", "GOOGLE_CLIENT_ID", "GEMINI_API_KEY", "DEEPSEEK_API_KEY", "THIRD_PARTY_API_KEY", "OPENAI_API_KEY", "VBEE_APP_ID") { [Environment]::SetEnvironmentVariable($n, $null) }
$env:ERLANGSHEN_PROJECTS_DIR = Join-Path ([IO.Path]::GetTempPath()) "erlangshen-e2e-$([guid]::NewGuid())"
$env:JWT_SECRET = "$([guid]::NewGuid())$([guid]::NewGuid())"
$env:INTERNAL_SERVICE_SECRET = "$([guid]::NewGuid())$([guid]::NewGuid())"
$env:ERLANGSHEN_ENGINE_TOKEN = "$([guid]::NewGuid())"
$env:AUTH_SERVICE_URL = "http://127.0.0.1:$($ports.auth)"
$env:LICENSE_SERVICE_URL = "http://127.0.0.1:$($ports.license)"
$env:CATALOG_SERVICE_URL = "http://127.0.0.1:$($ports.catalog)"
$env:AI_GATEWAY_URL = "http://127.0.0.1:$($ports.ai)"

function Assert-Status($Expected, $Uri, $Method = "Get", $Headers = @{}, $Body = $null) {
  try {
    $null = Invoke-RestMethod -Uri $Uri -Method $Method -Headers $Headers -ContentType "application/json" -Body $Body
    $code = 200
  } catch {
    if (-not $_.Exception.Response) { throw }
    $code = [int]$_.Exception.Response.StatusCode
  }
  if ($code -ne $Expected) { throw "Expected $Expected from $Method $Uri, got $code" }
}

$procs = @()
try {
  $env:PORT = $ports.auth
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/auth-service/dist/index.js"
  $env:PORT = $ports.license
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/license-service/dist/index.js"
  $env:PORT = $ports.catalog
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/catalog-service/dist/index.js"
  $env:PORT = $ports.gateway
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "node" -ArgumentList "services/api-gateway/dist/index.js"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","services/ai-gateway-service","--host","127.0.0.1","--port",$ports.ai,"--log-level","warning"
  $procs += Start-Process -PassThru -NoNewWindow -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","apps/local-engine","--host","127.0.0.1","--port",$ports.engine,"--log-level","warning"

  $deadline = (Get-Date).AddSeconds(30)
  foreach ($url in "$gw/health", "$env:AI_GATEWAY_URL/health", "$engine/health", "$env:AUTH_SERVICE_URL/health", "$env:LICENSE_SERVICE_URL/health", "$env:CATALOG_SERVICE_URL/health") {
    while ($true) {
      try { $null = Invoke-RestMethod $url -TimeoutSec 5; break }
      catch { if ((Get-Date) -gt $deadline) { throw "Timed out waiting for $url" }; Start-Sleep -Milliseconds 200 }
    }
  }

  Write-Output "1) Gateway Healthcheck"
  $h = Invoke-RestMethod "$gw/health"
  if ($h.upstreams.auth -ne "ok" -or $h.upstreams.license -ne "ok" -or $h.upstreams.catalog -ne "ok" -or $h.upstreams.ai -ne "ok") {
    throw "Upstream unhealthy: $($h | ConvertTo-Json -Compress)"
  }
  Write-Output "   OK: all 4 upstreams healthy"

  Write-Output "2) Public System & Releases"
  $sys = Invoke-RestMethod "$gw/api/v1/public/system"
  if ($sys.site_name -ne "ERLANG SHEN") { throw "Unexpected site_name: $($sys.site_name)" }
  Write-Output "   OK: site_name=$($sys.site_name), latest=$($sys.latest_release.version)"

  Write-Output "3) Dev Account Sign-in + Setup"
  # People sign in with Google, which cannot be automated; its token checks are unit tested in auth-service
  Assert-Status 503 "$gw/api/v1/auth/google" -Method Post -Body (@{ credential = "x" } | ConvertTo-Json)
  $reg = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/login" -ContentType "application/json" -Body (@{ email = "demo@erlangshen.app"; password = "Demo@123456" } | ConvertTo-Json)
  $hdr = @{ Authorization = "Bearer $($reg.access_token)" }
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/setup" -Headers $hdr -ContentType "application/json" -Body (@{ user_name = "e2e_director"; workspace_mode = "personal" } | ConvertTo-Json)
  Write-Output "   OK: signed in & setup completed, unconfigured Google sign-in refused"

  Write-Output "4) Upgrade Plan + Desktop Auth Flow + HWID Registration"
  $vbeeBody = @{ text = "hi"; provider = "vbee" } | ConvertTo-Json
  Assert-Status 200 "$gw/api/v1/auth/subscription" -Method Post -Headers $hdr -Body (@{ plan = "free" } | ConvertTo-Json)
  Assert-Status 403 "$gw/api/v1/ai/voice/synthesize" -Method Post -Headers $hdr -Body $vbeeBody # not in the free plan
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/subscription" -Headers $hdr -ContentType "application/json" -Body (@{ plan = "pro"; billing_cycle = "annual" } | ConvertTo-Json)
  $flow = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/desktop/flow" -ContentType "application/json" -Body (@{ device_name = "Legion E2E"; platform = "windows"; hwid = "es-hwid-e2e-99999" } | ConvertTo-Json)
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/desktop/authorize" -Headers $hdr -ContentType "application/json" -Body (@{ flow_id = $flow.flow_id; approve = $true } | ConvertTo-Json)
  $poll = Invoke-RestMethod "$gw/api/v1/auth/desktop/flow/$($flow.flow_id)/status?poll_token=$($flow.poll_token)"
  if ($poll.status -ne "authorized" -or -not $poll.access_token) { throw "Desktop flow failed" }
  $desktopHdr = @{ Authorization = "Bearer $($poll.access_token)" }
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/devices/register" -Headers $desktopHdr -ContentType "application/json" -Body (@{ hwid = "es-hwid-e2e-99999"; device_name = "Legion E2E"; platform = "windows" } | ConvertTo-Json)
  $devs = Invoke-RestMethod -Uri "$gw/api/v1/auth/devices" -Headers $hdr
  if ($devs.active_count -ne 1) { throw "Expected 1 active device, got $($devs.active_count)" }
  Write-Output "   OK: desktop pairing + HWID device registered (active_count=1)"

  Write-Output "5) Cross-Service AI Script + Voice + Quota"
  $scriptRes = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/ai/script/generate" -Headers $hdr -ContentType "application/json" -Body (@{ project_title = "Erlang Shen E2E"; language = "vi"; tone = "cinematic"; scenes = @(@{ index = 1; start_ms = 0; end_ms = 4000; transcript = "Hello" }) } | ConvertTo-Json -Depth 4)
  if ($scriptRes.mode -ne "offline-mock" -or $scriptRes.credits_used -ne 0) { throw "A script without an AI provider must be labelled as a mock and free" }
  Assert-Status 503 "$gw/api/v1/ai/voice/synthesize" -Method Post -Headers $hdr -Body $vbeeBody
  $internalHdr = @{ "x-internal-service-secret" = $env:INTERNAL_SERVICE_SECRET }
  function Send-Quota($Path, $Body) { Invoke-RestMethod -Method Post -Uri "$env:LICENSE_SERVICE_URL/internal/quota/$Path" -Headers $internalHdr -ContentType "application/json" -Body (@{ user_id = $reg.user.id } + $Body | ConvertTo-Json) }
  $kept = Send-Quota "consume" @{ credits = 7; action = "e2e" }
  $returned = Send-Quota "consume" @{ credits = 5; action = "e2e" }
  $null = Send-Quota "settle" @{ charge_id = $kept.charge_id }
  $null = Send-Quota "refund" @{ charge_id = $returned.charge_id }
  $subAfter = Invoke-RestMethod -Uri "$gw/api/v1/auth/subscription" -Headers $hdr
  if ($subAfter.subscription.used_quota_credits -ne 7) { throw "Expected 7 credits used, got $($subAfter.subscription.used_quota_credits)" }
  Write-Output "   OK: mock script free, voice refused by plan (403) and by missing provider (503) without charge, quota counted and refunded"

  Write-Output "6) VietQR Checkout + Roadmap + Contact + Presets"
  $ord = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/checkout/orders" -Headers $hdr -ContentType "application/json" -Body (@{ plan = "ultra"; billing_cycle = "monthly" } | ConvertTo-Json)
  $conf = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/checkout/orders/$($ord.order.id)/confirm" -Headers $hdr
  if ($conf.order.status -ne "paid" -or $conf.subscription.plan -ne "ultra") { throw "VietQR checkout failed" }
  $ent = Invoke-RestMethod -Uri "$gw/api/v1/auth/entitlements" -Headers $hdr
  if ($ent.entitlements.maxExportResolution -ne "4k") { throw "Expected 4k export entitlement for ultra" }
  $presets = Invoke-RestMethod -Uri "$gw/api/v1/ai/presets"
  if ($presets.items.Count -lt 4) { throw "Expected >=4 AI presets" }
  $rm = Invoke-RestMethod -Uri "$gw/api/v1/public/roadmap"
  $vote = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/public/roadmap/$($rm.items[0].id)/vote"
  if ($vote.item.votes -ne ($rm.items[0].votes + 1)) { throw "Roadmap vote failed" }
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/public/contact" -ContentType "application/json" -Body (@{ name = "E2E"; email = "e2e@erlangshen.app"; subject = "E2E Check"; message = "Testing contact inbox"; source = "contact" } | ConvertTo-Json)
  Write-Output "   OK: VietQR ($($conf.order.transfer_code) -> ultra 4k), presets=$($presets.items.Count), roadmap vote=$($vote.item.votes)"

  Write-Output "7) Admin Overview Aggregation + Local Engine .esproj"
  $adminLogin = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/login" -ContentType "application/json" -Body (@{ email = "admin@erlangshen.app"; password = "Admin@123456" } | ConvertTo-Json)
  $adminHdr = @{ Authorization = "Bearer $($adminLogin.access_token)" }
  $ov = Invoke-RestMethod -Uri "$gw/api/v1/admin/overview" -Headers $adminHdr
  $eng = Invoke-RestMethod "$engine/health"
  $engHdr = @{ "x-engine-token" = $env:ERLANGSHEN_ENGINE_TOKEN }
  $savedProj = Invoke-RestMethod -Headers $engHdr -Method Post -Uri "$engine/esproj" -ContentType "application/json" -Body (@{ id = "e2e_tmp_proj"; title = "E2E Film"; video_path = "D:/raw.mp4" } | ConvertTo-Json)
  $null = Invoke-RestMethod -Headers $engHdr -Method Delete -Uri "$engine/esproj/e2e_tmp_proj"
  if (-not $savedProj.manifest.checksum) { throw "Missing .esproj checksum" }
  Write-Output "   OK: admin overview (users=$($ov.total_users), devices=$($ov.total_devices), open_contacts=$($ov.contacts_open)), local-engine=$($eng.status) (ffmpeg=$($eng.ffmpeg_available), yt_dlp=$($eng.yt_dlp_available), enc=$($eng.recommended_encoder))"

  Write-Output "8) Admin switches"
  function Set-System($Patch) { $null = Invoke-RestMethod -Method Put -Uri "$gw/api/v1/admin/system-config" -Headers $adminHdr -ContentType "application/json" -Body ($Patch | ConvertTo-Json) }
  Set-System @{ maintenance_mode = $true; desktop_login_enabled = $false }
  Assert-Status 503 "$gw/api/v1/auth/entitlements" -Headers $hdr
  Assert-Status 200 "$gw/api/v1/auth/entitlements" -Headers $adminHdr
  Set-System @{ maintenance_mode = $false }
  Assert-Status 200 "$gw/api/v1/auth/entitlements" -Headers $hdr
  Assert-Status 403 "$gw/api/v1/auth/desktop/flow" -Method Post -Body "{}"
  Set-System @{ desktop_login_enabled = $true }
  Write-Output "   OK: maintenance and desktop sign-in switches take effect at once"

  Write-Output "9) Security: spoofed identity, internal routes, engine token"
  $spoof = @{ "x-user-id" = "attacker"; "x-user-role" = "admin" }
  $planBody = @{ plan = "ultra" } | ConvertTo-Json
  $quotaBody = @{ user_id = "usr_demo_001"; credits = 1; action = "x" } | ConvertTo-Json
  Assert-Status 403 "$gw/api/v1/admin/devices" -Headers $spoof
  Assert-Status 403 "$gw/api/v1/admin/users/attacker/subscription" -Method Post -Headers $spoof -Body $planBody
  Assert-Status 403 "$gw/api/v1/admin/releases" -Headers $spoof
  Assert-Status 401 "$gw/api/v1/ai/script/generate" -Method Post -Headers $spoof -Body "{}"
  Assert-Status 403 "$env:LICENSE_SERVICE_URL/admin/devices" -Headers $spoof
  Assert-Status 403 "$env:LICENSE_SERVICE_URL/internal/quota/consume" -Method Post -Body $quotaBody
  Assert-Status 401 "$engine/esproj"
  # Revoking the desktop session must cut its access token off from every service immediately
  $null = Invoke-RestMethod -Uri "$gw/api/v1/auth/devices" -Headers $desktopHdr
  $revokeBody = @{ revoke_others = $true; current_refresh_token = $reg.refresh_token } | ConvertTo-Json
  $null = Invoke-RestMethod -Method Post -Uri "$gw/api/v1/auth/sessions/revoke" -Headers $hdr -ContentType "application/json" -Body $revokeBody
  Assert-Status 401 "$gw/api/v1/auth/me" -Headers $desktopHdr
  Assert-Status 401 "$gw/api/v1/auth/devices" -Headers $desktopHdr
  Assert-Status 401 "$gw/api/v1/ai/script/generate" -Method Post -Headers $desktopHdr -Body "{}"
  $null = Invoke-RestMethod -Uri "$gw/api/v1/auth/devices" -Headers $hdr
  Write-Output "   OK: all rejected"
  Write-Output "`n=== ALL E2E CHECKS PASSED ==="
} finally {
  foreach ($p in $procs) {
    if ($p -and -not $p.HasExited) {
      # /T: version managers such as nvm run the real node as a child process
      if ($env:OS -eq "Windows_NT") { & taskkill.exe /PID $p.Id /T /F | Out-Null } else { Stop-Process -Id $p.Id -Force }
    }
  }
  if (Test-Path $env:ERLANGSHEN_PROJECTS_DIR) { Remove-Item -Recurse -Force $env:ERLANGSHEN_PROJECTS_DIR }
  foreach ($n in $envNames) { [Environment]::SetEnvironmentVariable($n, $savedEnv[$n]) }
}
