# Installs a GitLab Runner on this Windows machine and registers it for this project only. The pipeline
# then runs here: Linux jobs in Docker, the Tauri check directly in PowerShell.
# Needs Git, Docker Desktop, Rust and a signed-in glab (glab auth login). Run it again to update or repair
# the runner: it restarts the runner, which ends running jobs, and keeps an existing registration.
# Jobs tagged "windows" run with your own account's rights, so keep this to a repository you control.
param(
  [string]$Dir = "D:\gitlab-runner",
  [string]$Project = "nghiaasi4n/erlangshen"
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$version = "v19.7.0"
$sha256 = "77822bdcb1f6c53c4537548138a187cd0694a6d029f2d342b74db30588e5cfeb"

$env:Path += ";$env:LOCALAPPDATA\Programs\glab"
foreach ($tool in "git", "docker", "cargo", "glab") {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed" }
}

function Invoke-GitLab {
  $json = & glab api @args
  if ($LASTEXITCODE -ne 0) { throw "glab api failed. Is glab signed in?" }
  ($json -join "`n") | ConvertFrom-Json
}

$exe = Join-Path $Dir "gitlab-runner.exe"
$config = Join-Path $Dir "config.toml"

if (-not (Test-Path $Dir)) {
  $null = New-Item -ItemType Directory $Dir
  # config.toml holds the runner tokens, and anything placed here runs as this user
  & icacls.exe $Dir /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not restrict access to $Dir" }
}

if (-not (Test-Path $exe) -or (Get-FileHash $exe).Hash -ne $sha256) {
  Write-Output "Downloading GitLab Runner $version"
  $download = "$exe.download"
  Invoke-WebRequest "https://gitlab-runner-downloads.s3.amazonaws.com/$version/binaries/gitlab-runner-windows-amd64.exe" -OutFile $download -UseBasicParsing
  if ((Get-FileHash $download).Hash -ne $sha256) { Remove-Item $download; throw "Checksum mismatch: download discarded" }
}
Get-Process gitlab-runner -ErrorAction SilentlyContinue | Where-Object Path -eq $exe | ForEach-Object {
  Stop-Process -Id $_.Id -Force
  $_.WaitForExit()
}
if (Test-Path "$exe.download") { Move-Item -Force "$exe.download" $exe }

if (-not (Test-Path $config)) {
  Write-Output "Registering the runners"
  $api = "projects/" + [uri]::EscapeDataString($Project)
  $id = (Invoke-GitLab $api).id
  $linux = Invoke-GitLab --method POST user/runners -f runner_type=project_type -f "project_id=$id" -f "description=$env:COMPUTERNAME Docker" -F run_untagged=true -F locked=true
  $windows = Invoke-GitLab --method POST user/runners -f runner_type=project_type -f "project_id=$id" -f "description=$env:COMPUTERNAME Windows" -f tag_list=windows -F run_untagged=false -F locked=true
  # GitLab's own runners would need the account owner to verify their identity
  $null = Invoke-GitLab --method PUT $api -F shared_runners_enabled=false
  $root = $Dir.Replace("\", "/")
  $toml = @"
concurrent = 4

[[runners]]
  name = "docker"
  url = "https://gitlab.com"
  id = $($linux.id)
  token = "$($linux.token)"
  executor = "docker"
  limit = 3
  request_concurrency = 2
  [runners.docker]
    image = "alpine:3.22"
    pull_policy = ["if-not-present"]
    volumes = ["/cache", "/certs/client"]
    # Only the Docker-in-Docker service of the container job is privileged, never the job itself
    privileged = false
    services_privileged = true
    allowed_privileged_services = ["docker:*-dind"]

[[runners]]
  name = "windows"
  url = "https://gitlab.com"
  id = $($windows.id)
  token = "$($windows.token)"
  executor = "shell"
  shell = "powershell"
  limit = 1
  request_concurrency = 2
  builds_dir = "$root/builds"
  cache_dir = "$root/cache"
"@
  # Without a byte order mark, which the TOML parser rejects
  [IO.File]::WriteAllText($config, $toml)
}

# Starts with the session rather than as a service: Docker Desktop and Rust belong to this user
$log = Join-Path $Dir "runner.log"
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath("Startup")) "GitLab Runner.lnk"))
$shortcut.TargetPath = "$PSHOME\powershell.exe"
$shortcut.Arguments = "-NoProfile -WindowStyle Hidden -Command `"& cmd.exe /c '$exe run --config $config --working-directory $Dir > $log 2>&1'`""
$shortcut.WorkingDirectory = $Dir
$shortcut.WindowStyle = 7
$shortcut.Save()
# Through Explorer, so that the runner does not end together with this terminal
& explorer.exe $shortcut.FullName

$deadline = (Get-Date).AddSeconds(30)
while (-not (Get-Process gitlab-runner -ErrorAction SilentlyContinue | Where-Object Path -eq $exe)) {
  if ((Get-Date) -gt $deadline) { throw "The runner did not start. See $log" }
  Start-Sleep -Milliseconds 500
}
& $exe verify --config $config
if ($LASTEXITCODE -ne 0) { throw "GitLab does not accept the runners" }
Write-Output "GitLab Runner is running and starts again when you sign in. Log: $log"
