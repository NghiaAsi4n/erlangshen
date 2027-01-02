# Development

## Prerequisites

- **Node.js** 22.12 or later with **npm** 10 or later
- **Python** 3.12 or later
- **FFmpeg and ffprobe** on `PATH` for scene detection and export (Windows: `winget install Gyan.FFmpeg`)
- **Rust** and the Tauri v2 build tools, for the desktop app only:
  - Windows: Visual Studio 2022 Build Tools (Desktop development with C++) and WebView2
  - macOS: Xcode Command Line Tools
  - Linux: `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libgtk-3-dev`
- **Docker** with Compose, for the container stack only

## Run

The [quick start](../README.md#quick-start) installs and starts everything. `start-backend.ps1` runs the compiled Node
services, so run `npm run build:services` again after changing them. Development data is kept in `.data/postgres`.

| Command | Purpose |
| :--- | :--- |
| `.\scripts\start-backend.ps1` | Start the gateway, the services and the local engine |
| `npm run dev:web` | Website with hot reload on port 3000 |
| `npm run dev:desktop` | Desktop app with hot reload |
| `npm run dev --workspace=@erlangshen/desktop` | Desktop interface in a browser on port 1420 |
| `npm run tauri:build --workspace=@erlangshen/desktop` | Desktop installer |
| `python cli.py serve` (in `apps/local-engine`) | Local engine alone |

To use the local engine from the browser preview, put the [engine token](architecture.md#local-engine-access) in
`apps/desktop/.env.local` as `VITE_ENGINE_TOKEN`.

## Test

```powershell
npm run test:services                          # Node services
npm run test --workspace=@erlangshen/desktop   # desktop logic
npm run build:web
npm run build:desktop
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Run the Python tests with `python -m pytest` in `services/ai-gateway-service` and in `apps/local-engine`.

The Node tests run their SQL on an embedded PostgreSQL, so they need no database. The local engine tests cut and mix real
films, and are skipped when FFmpeg is missing.

The end-to-end suite starts its own backend and checks sign-in, plan upgrade, desktop pairing, device licences, credits
and the admin switches:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-e2e.ps1
```

Add `-PortOffset 10000` to run it beside a running stack.

## Continuous integration

[`.gitlab-ci.yml`](../.gitlab-ci.yml) runs on every push to a branch other than `main`. A job runs only when the branch
changes files it depends on.

| Job | What it proves |
| :--- | :--- |
| Node services | Contracts and services build, unit tests pass, no high-severity advisories |
| Python | AI gateway and local engine tests pass |
| Web build | The Next.js production build succeeds |
| Desktop UI | The desktop unit tests pass and the interface builds |
| Desktop shell (Windows) | The Rust shell compiles on Windows, the platform the app ships for |
| End-to-end | `verify-e2e.ps1` passes against all services and the local engine |
| Containers | The Compose stack starts in production mode, keeps accounts when containers are recreated, exposes no internal port, runs as non-root and has no fixable critical vulnerability |
| CI passed | Every job the change needs has succeeded |

The advisory check leaves out `apps/web`, whose open advisories need a major Next.js upgrade.

### Landing a change

[`scripts/land.ps1`](../scripts/land.ps1) merges `main` into the branch, waits for `CI passed` on that exact commit and
fast-forwards `main` to it. Branches queue, so each one is tested together with everything that landed before it. `main`
is not tested a second time.

### Runner

Jobs run on a self-hosted GitLab Runner on Windows: Linux jobs in Docker, the Rust check directly in PowerShell. Install
Docker Desktop, Rust and [`glab`](https://gitlab.com/gitlab-org/cli), sign in with `glab auth login`, then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitlab-runner.ps1
```

The script registers the runner for this project only, turns off GitLab's shared runners for it and starts it whenever
you sign in to Windows. Jobs wait while that machine or Docker Desktop is off.
