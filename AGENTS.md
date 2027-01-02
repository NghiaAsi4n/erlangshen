# Agent guide

Rules for coding agents, and for people, who change this repository. Erlang Shen is a **monorepo of microservices**. A
small system that is honestly described, reproducible and well operated beats more features.

| Read | Before |
| :--- | :--- |
| [README.md](README.md) | Anything: what the system is and where things are |
| [docs/architecture.md](docs/architecture.md) | Changing how services talk, store data or check access |
| [docs/configuration.md](docs/configuration.md) | Adding or renaming an environment variable |
| [docs/development.md](docs/development.md) | Running, testing or changing CI |
| `.agents/skills/erlangshen-design-engineering-guardrails/SKILL.md` | Touching the landing page, logo or cinema imagery |

**Never, without asking the user first:** force-push, rewrite pushed history, merge with failed or skipped checks, spend
money, create an account, change DNS or touch a deployed environment.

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
- When removing a merged branch, use `git worktree remove <path>` and `git branch -d <branch>`.
  If either refuses, there is unsaved work: stop and ask, never force.

## 2. Commits and merging

The repository lives on GitLab, and the remote `origin` points there. The remote `github` is a mirror: push
only `main` to it, and only after GitLab has it.

The user has approved this flow in advance. When a task is finished, commit, push and merge it without
asking and without leaving a manual step for the user.

**Before every commit, check that it holds only your own work from this task:**

1. Run `git status --short` and read `git diff` for every file you plan to stage. A worktree can contain
   changes you did not make.
2. Stage by path: `git add <file> ...`. Never use `git add -A`, `git add .`, `git add <folder>` or
   `git commit -a`. If a file also contains someone else's edits, stage only your hunks.
3. Read `git diff --cached`. Unstage anything you cannot explain as part of this task, and look for
   secrets, debug output and generated files.
4. Commit, then compare `git show --stat HEAD` with what you meant to change.

Leave other changes where they are: do not commit, stash, revert or delete them. Mention them in your report.

**Before every push,** read `git log --stat origin/main..HEAD` and make sure each commit belongs to this task.

**Merging into `main`:**

1. Finish the checks in section 4 and commit.
2. Run `.\scripts\land.ps1` in your worktree, in the background, because it can take a while. Worktrees land one
   at a time: it waits for its turn, merges `origin/main`, pushes your branch, waits until `CI passed` succeeds on
   that exact commit, fast-forwards `main` and updates the `github` mirror. Jobs the change does not need are left
   out of the pipeline; that is not a skipped check.
3. Your branch is on `main` only when the script prints `LANDED`. If it prints `NOT LANDED`, fix the reason it
   gives and run it again. For a conflict, merge `origin/main` yourself and repeat the checks first.
4. Then remove your worktree and branch, and fast-forward the main checkout with `git pull --ff-only` if it has
   no uncommitted changes.

Never push to `main` by hand, and never push a commit to it that CI has not passed: that also wastes the CI run of
whoever is landing.

Pipelines run on this machine, on the runner in `D:\gitlab-runner`. If jobs stay pending, start Docker Desktop
and, if that is not enough, run `.\scripts\setup-gitlab-runner.ps1` again. It ends running jobs, so first check
that no other pipeline is running.

- Merge only your own branch. Never merge another agent's branch unless the user asks.
- One purpose per commit, using Conventional Commits (`fix(auth): expire idle sessions`). A security fix
  must not be hidden inside a feature commit.
- Still ask first before force-pushing, rewriting pushed history, or merging when CI fails or a check was
  skipped. The approvals in section 6 also still apply.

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
- Update the README, `docs/` and `.env.example` in the same change as the behaviour they describe. Never document
  something that does not exist yet as if it did.
- Keep the README a short entry point. Details belong in `docs/`, each fact in one place.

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
