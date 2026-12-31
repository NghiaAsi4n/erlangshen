# Working rules for agents

Erlang Shen is a **monorepo of microservices**. It is a portfolio project for a DevOps job
application: a small system that is honestly described, reproducible and well operated beats more features.

Setup, ports and commands are in [README.md](README.md). Before touching the landing page, logo or
cinema imagery, read `.agents/skills/erlangshen-design-engineering-guardrails/SKILL.md`.

## 1. One agent, one branch, one worktree

Assume another agent is working in this repository unless the user says otherwise.

- Never edit files in the main checkout (`D:\repos\erlangshen`) for a task. It stays on `main` so the user
  can run the app from it. Reading there is fine.
- Start every task that changes files from an up-to-date `main`:

  ```powershell
  git fetch origin
  git worktree add ../erlangshen-worktrees/<slug> -b <type>/<slug> origin/main
  ```

  `<type>` is one of `feat`, `fix`, `security`, `infra`, `docs`, `refactor`. A worktree feature built into
  your tool is equally fine.
- In the new worktree run `npm ci`, then `npm run build:contracts`. Do not link or copy `node_modules`
  from another checkout: its workspace links would load the other checkout's code.
- Only work in your own worktree and on your own branch. Do not switch branches, stash, reset or clean
  anywhere else.
- If two tasks need the same file, say so and let the user decide the order. `package-lock.json`,
  `packages/contracts` and `docker-compose.yml` are the usual collisions.
- After the branch is merged, remove it with `git worktree remove <path>` and `git branch -d <branch>`.
  If either refuses, there is unsaved work: stop and ask, never force.

## 2. Commits and merging

- Commit, push or open a pull request only when the user asks.
- Never commit or push directly to `main`. Changes reach it through a pull request.
- Stage files by name. Never use `git add -A`, `git add .` or `git commit -a`: they sweep up other
  people's work.
- One purpose per commit, using Conventional Commits (`fix(auth): expire idle sessions`). A security fix
  must not be hidden inside a feature commit.
- Never force-push a shared branch or rewrite pushed history.

## 3. Shared machine

- Ports 3000, 1420, 8080-8084 and 18920 may belong to the user or another agent. Check before binding.
- Stop only processes you started, by process id. Never kill every `node` or `python`.
- Test beside a running stack with `.\scripts\verify-e2e.ps1 -PortOffset 10000`; give each agent its own offset.

## 4. Definition of done

- Run the checks for what you changed, and report failures and skipped checks plainly.

  | Changed | Check |
  | :--- | :--- |
  | `packages/contracts` | `npm run build:contracts`, then every consumer below |
  | Node services | `npm run build:services` and `npm run test:services` |
  | `services/ai-gateway-service`, `apps/local-engine` | `python -m pytest` in that folder |
  | `apps/web` | `npm run build:web` |
  | `apps/desktop` | `npm run build:desktop`, and `cargo check` for Rust changes |
  | Behaviour across services | `verify-e2e.ps1` |

- A bug fix comes with a test that fails without it.
- Update README and `.env.example` in the same change as the behaviour they describe. Never document
  something that does not exist yet as if it did.

## 5. Security

- Never commit secrets, `.env` or `.data/`, and never ask for a secret in chat. The user puts it in `.env`.
- Fail closed: a missing secret or an unreachable auth or licence check means refuse, not allow.
- Identity comes from a verified token, never from a client header. New `/internal/*` routes must check
  `INTERNAL_SERVICE_SECRET`.
- Validate every request body with an explicit schema, including admin routes.
- Never return or log PINs, tokens or passwords outside development mode.

## 6. Engineering decisions

- Keep one repository and keep the services separate. Do not merge or split them without asking.
- Never fake success. If a tool, file or provider is missing, return an error instead of sample data.
- Infrastructure is code: Dockerfiles, Compose, pipelines and cloud resources live in this repository,
  not in manual console steps.
- Prefer free tiers and local tools. Ask before anything that costs money, creates an account, changes DNS
  or touches a deployed environment.
- Ask before adding a dependency that a few lines of code could replace.
