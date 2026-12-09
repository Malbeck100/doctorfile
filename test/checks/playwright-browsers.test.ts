import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getCheck } from "../../src/checks/index.js";
import type { CheckContext } from "../../src/types.js";

describe("Playwright browsers check", () => {
  let cwd: string;
  beforeEach(() => { cwd = mkdtempSync(path.join(tmpdir(), "doctorfile-pw-")); });
  afterEach(() => { rmSync(cwd, { recursive: true, force: true }); });

  function run(env: CheckContext["env"], platform = process.platform) {
    return getCheck("playwright-browsers").run({ type: "playwright-browsers" },
      { cwd, env, platform, timeoutMs: 2000 });
  }

  function install(dir: string) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "INSTALLATION_COMPLETE"), "");
  }

  it("fails with an install command for missing, incomplete, or utility-only caches", async () => {
    const env = { PLAYWRIGHT_BROWSERS_PATH: "cache" };
    assert.equal((await run(env)).passed, false);
    mkdirSync(path.join(cwd, "cache", "chromium-123"), { recursive: true });
    install(path.join(cwd, "cache", "ffmpeg-123"));
    const result = await run(env);
    assert.equal(result.passed, false);
    assert.match(result.fix ?? "", /npx playwright install/);
  });

  for (const [platform, engine] of [["linux", "chromium"], ["win32", "firefox"], ["darwin", "webkit"]] as const) {
    it(`finds a finished ${engine} installation in the ${platform} cache`, async () => {
      const env = { HOME: cwd, XDG_CACHE_HOME: cwd, LOCALAPPDATA: cwd };
      const cache = platform === "darwin" ? path.join(cwd, "Library", "Caches") : cwd;
      install(path.join(cache, "ms-playwright", engine + "-123"));
      assert.equal((await run(env, platform)).passed, true);
    });
  }

  it("checks the package-local cache for hermetic headless installations", async () => {
    const core = path.join(cwd, "node_modules", "playwright-core");
    install(path.join(core, ".local-browsers", "chromium_headless_shell-123"));
    writeFileSync(path.join(core, "package.json"), '{"name":"playwright-core"}');
    assert.equal((await run({ PLAYWRIGHT_BROWSERS_PATH: "0" })).passed, true);
  });
});
