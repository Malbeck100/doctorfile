# doctorfile

[![CI](https://github.com/Malbeck100/doctorfile/actions/workflows/ci.yml/badge.svg)](https://github.com/Malbeck100/doctorfile/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)

**Declarative, cross-platform repository preflight & dev-environment checker (`doctor.toml`).**

Stop maintaining fragile README prerequisite lists and OS-specific `scripts/check-env.sh` scripts that break on Windows or macOS. Drop one `doctor.toml` into your repo and let every contributor run `npx doctorfile` for an instant green/red checklist with exact fix instructions.

- **Zero runtime dependencies** — built-in TOML parser, SemVer range evaluator, TCP/HTTP/disk/git/env/CLI checks on pure Node.js.
- **Runs in parallel** — checks execute concurrently in milliseconds.
- **Auto-init** — `npx doctorfile init` scans `package.json`, `pyproject.toml`, `Cargo.toml`, and `go.mod` to generate a starter `doctor.toml` in 1 second.
- **CI-ready** — `--json`, `--tag <tag>`, OS filters (`os = ["linux", "darwin"]`), `severity = "warn"`, and deterministic exit codes.

---

## Try It in 5 Seconds

```bash
# 1. Auto-generate a doctor.toml for your repo
npx doctorfile init

# 2. Run all preflight checks in parallel
npx doctorfile
```

```text
doctorfile (my-service)

  PASS  Node.js (>=20.0.0)                 node 22.17.0 (satisfies >=20.0.0) (24ms)
  PASS  Git installed                      git 2.45.1 found (18ms)
  PASS  Dependencies installed             "node_modules" found (1ms)
  FAIL  PostgreSQL reachable               Cannot connect to 127.0.0.1:5432 (ECONNREFUSED) (4ms)
        ↳ Start Postgres via docker compose up -d postgres
  WARN  At least 2 GB free disk space      1.40 GB free (required >= 2 GB) (1ms)

  PREFLIGHT FAILED  3 passed, 1 failed, 1 warnings, 0 skipped (32ms)
```

---

## Example `doctor.toml`

```toml
[meta]
name = "acme-api"
description = "Local developer preflight checks"

[[check]]
type = "command"
name = "Node.js >= 20"
bin = "node"
args = ["--version"]
version = ">=20.0.0"
tags = ["toolchain"]
fix = "Install Node.js 20+ from https://nodejs.org"

[[check]]
type = "port"
name = "Dev port 3000 is free"
port = 3000
expect = "free"
tags = ["dev"]
fix = "Stop the process listening on port 3000"

[[check]]
type = "tcp"
name = "PostgreSQL reachable"
host = "127.0.0.1"
port = 5432
tags = ["db"]
fix = "Run docker compose up -d postgres"

[[check]]
type = "http"
name = "Local API healthcheck"
url = "http://127.0.0.1:8080/health"
expected_status = 200
severity = "warn"
tags = ["services"]

[[check]]
type = "env"
name = "API keys present"
vars = ["DATABASE_URL", "SESSION_SECRET"]
tags = ["config"]
fix = "Export DATABASE_URL and SESSION_SECRET in your shell"
```

---

## Built-in Check Plugins

| Check Type | Aliases | What It Validates |
| --- | --- | --- |
| `command` | `cmd`, `bin`, `tool` | Binary exists on `PATH` and satisfies SemVer range (`>=20.0.0`, `^3.12`, etc.) |
| `port` | — | Local TCP port is `free` (available) or `open` (service listening) |
| `http` | `url` | HTTP endpoint responds with `expected_status` within timeout |
| `env` | `envvar` | Required env var names are set & non-empty in `process.env` (never prints values) |
| `file` | `path`, `exists` | Required file or directory exists (`kind = "file" \| "dir"`) |
| `tcp` | `socket` | Remote or local TCP `host:port` accepts connections |
| `playwright-browsers` | — | At least one completed Chromium, Firefox, or WebKit installation in the Playwright cache (honors `PLAYWRIGHT_BROWSERS_PATH`) |
| `python-venv` | — | Runs the first Python interpreter found in `.venv` then `venv` under the project directory and checks an optional SemVer range (e.g. `version = ">=3.11, <4"`). No activation needed. |
| `disk` | `space` | Filesystem has at least `min_gb` free disk space |
| `git` | — | Inside a Git repo + optional `require_clean = true` or `hook = "pre-commit"` |

---

## Add a Check Plugin in 10 Minutes

Want native checks for **Redis**, **PostgreSQL**, **ClickHouse**, **Docker daemon**, **Kubernetes context**, **AWS SSO**, **Ollama**, **Playwright**, or **TLS certs**?

```bash
npm run new-check -- redis
```

Check out the open [`check`](https://github.com/Malbeck100/doctorfile/labels/check) `good first issue` tickets and [CONTRIBUTING.md](CONTRIBUTING.md)!

## License

[MIT](LICENSE)
