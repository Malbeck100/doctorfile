# Contributing to `doctorfile`

Thanks for helping make repository onboarding painless! Adding a new built-in check plugin (Redis, Postgres, Docker, ClickHouse, Kubernetes context, AWS SSO, Rustup, CUDA, etc.) takes **10–15 minutes** in a single file + unit test.

## Quickstart

```bash
git clone https://github.com/Malbeck100/doctorfile.git
cd doctorfile
npm install
npm run typecheck
npm test
```

`doctorfile` intentionally has **zero runtime dependencies** — everything uses Node.js built-ins (`node:net`, `node:tls`, `node:dns`, `node:fs`, `node:child_process`, `fetch`).

## Adding a Check Plugin (4 steps)

1. Scaffold the check plugin and unit test:
   ```bash
   npm run new-check -- redis
   ```
2. Implement `run(def, ctx)` in `src/checks/<id>.ts`.
   - Use pure Node.js built-ins (no new runtime dependencies).
   - Never print secret values or read `.env` files.
   - Return clear `message` + actionable `fix` hints on failure.
3. Register `<name>Check` in `src/checks/index.ts`, re-export in `src/index.ts`, and add a row to `README.md`.
4. Add unit tests (using local mock sockets/servers or fixtures so tests pass offline on Linux, macOS, and Windows), then run:
   ```bash
   npm run typecheck && npm test
   ```
