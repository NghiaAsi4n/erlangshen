# Lands the current branch on main: merges origin/main, pushes, waits for "CI passed" on that exact commit,
# fast-forwards main and updates the GitHub mirror. Run it in your own worktree with everything committed.
# Only one worktree lands at a time. The others wait here, so nobody's CI run is wasted by someone else
# reaching main first. Windows releases the lock when this process ends, even if it is killed.
# Needs a signed-in glab. Waiting can take a while, so agents should run it in the background.
param(
  [int]$QueueMinutes = 90,
  [int]$CiMinutes = 40,
  [int]$PollSeconds = 10
)
$ErrorActionPreference = "Stop"

function Stop-Landing([string]$Reason) {
  Write-Output "NOT LANDED: $Reason"
  exit 1
}

function Get-Api([string]$Path) {
  # A failed request is retried by the caller: GitLab or the network may be away for a moment
  $json = glab api $Path
  if ($LASTEXITCODE -ne 0) { return $null }
  $data = ($json -join "`n") | ConvertFrom-Json
  return $data # through a variable, because Windows PowerShell hands over a JSON list as one object
}

function Wait-Ci([string]$Sha) {
  $deadline = (Get-Date).AddMinutes($CiMinutes)
  while ((Get-Date) -lt $deadline) {
    $pipeline = Get-Api "projects/$project/pipelines?sha=$Sha&per_page=1" | Select-Object -First 1
    if ($pipeline -and $pipeline.status -in "success", "failed", "canceled", "skipped") {
      $jobs = Get-Api "projects/$project/pipelines/$($pipeline.id)/jobs?per_page=100"
      if ($jobs) {
        $jobs | ForEach-Object { Write-Output "  $($_.name): $($_.status) ($($_.id))" }
        if ($jobs | Where-Object { $_.name -eq "CI passed" -and $_.status -eq "success" }) { return }
        Stop-Landing "pipeline $($pipeline.id) ended as '$($pipeline.status)' without 'CI passed'"
      }
    }
    Start-Sleep $PollSeconds
  }
  Stop-Landing "CI did not finish within $CiMinutes minutes"
}

$branch = git branch --show-current
if (-not $branch -or $branch -eq "main") { Stop-Landing "check out your own branch first, not '$branch'" }
if (git status --porcelain --untracked-files=no) { Stop-Landing "commit your changes first" }
if ((git remote get-url origin) -notmatch "gitlab\.com[:/](.+?)(\.git)?$") { Stop-Landing "origin is not on gitlab.com" }
$project = [uri]::EscapeDataString($Matches[1])

# The .git folder is shared by every worktree of this repository
$lockFile = Join-Path (git rev-parse --path-format=absolute --git-common-dir) "land.lock"
$deadline = (Get-Date).AddMinutes($QueueMinutes)
$lock = $null
$announced = ""
while (-not $lock) {
  try {
    $lock = [IO.File]::Open($lockFile, "OpenOrCreate", "ReadWrite", "Read")
  } catch [IO.IOException] {
    if ((Get-Date) -gt $deadline) { Stop-Landing "still waiting after $QueueMinutes minutes" }
    $reader = [IO.File]::Open($lockFile, "Open", "Read", "ReadWrite")
    try { $holder = (New-Object IO.StreamReader $reader).ReadToEnd() } finally { $reader.Dispose() }
    if ($holder -ne $announced) { Write-Output "Waiting for $holder to land"; $announced = $holder }
    Start-Sleep -Milliseconds (Get-Random -Minimum 1000 -Maximum 3000)
  }
}
try {
  $name = [Text.Encoding]::UTF8.GetBytes($branch)
  $lock.SetLength(0)
  $lock.Write($name, 0, $name.Length)
  $lock.Flush()

  # Someone who pushes to main without this script can still get in between, hence the second try
  foreach ($attempt in 1..2) {
    git fetch --quiet origin
    if ($LASTEXITCODE -ne 0) { Stop-Landing "could not fetch origin" }
    git merge --no-edit --quiet origin/main
    if ($LASTEXITCODE -ne 0) {
      git diff --name-only --diff-filter=U | ForEach-Object { Write-Output "  conflict: $_" }
      git merge --abort
      Stop-Landing "main conflicts with this branch. Merge origin/main yourself, run the checks, then land again"
    }
    $sha = git rev-parse HEAD
    git merge-base --is-ancestor $sha origin/main
    if ($LASTEXITCODE -eq 0) { Stop-Landing "main already holds everything on this branch" }
    git push --quiet origin "HEAD:refs/heads/$branch"
    if ($LASTEXITCODE -ne 0) { Stop-Landing "could not push $branch" }
    Write-Output "Waiting for CI on $sha"
    Wait-Ci $sha
    git push --quiet origin "${sha}:refs/heads/main"
    if ($LASTEXITCODE -eq 0) {
      git push --quiet github "${sha}:refs/heads/main"
      if ($LASTEXITCODE -ne 0) { Write-Output "WARNING: main is on GitLab, but the GitHub mirror was not updated" }
      Write-Output "LANDED $sha"
      exit 0
    }
    Write-Output "main moved while CI ran"
  }
  Stop-Landing "main kept moving"
} finally {
  $lock.Dispose()
}
