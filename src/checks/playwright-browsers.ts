import fs from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import type { CheckContext, CheckPlugin } from "../types.js";

function browserCache({ cwd, env, platform }: CheckContext): string {
  const override = env.PLAYWRIGHT_BROWSERS_PATH;
  if (override === "0") {
    const resolve = createRequire(path.join(cwd, "package.json")).resolve;
    return path.join(path.dirname(resolve("playwright-core/package.json")), ".local-browsers");
  }
  if (override) return path.resolve(env.INIT_CWD || cwd, override);
  const home = env.HOME || env.USERPROFILE || homedir();
  const parent = platform === "win32" ? env.LOCALAPPDATA || path.join(home, "AppData", "Local")
    : platform === "darwin" ? path.join(home, "Library", "Caches")
    : env.XDG_CACHE_HOME || path.join(home, ".cache");
  return path.join(parent, "ms-playwright");
}

export const playwrightBrowsersCheck: CheckPlugin = {
  id: "playwright-browsers",
  name: "Playwright Browsers",
  description: "Checks for a completed Chromium, Firefox, or WebKit installation in the Playwright cache.",
  exampleToml: `[[check]]
type = "playwright-browsers"
name = "Playwright browsers installed"`,

  run(def, ctx) {
    const fix = def.fix ?? "Run npx playwright install.";
    try {
      const cache = browserCache(ctx);
      for (const entry of fs.readdirSync(cache, { withFileTypes: true })) {
        if (entry.isDirectory() && /^(chromium(?:_headless_shell)?|firefox|webkit)-\d+$/.test(entry.name)
          && fs.existsSync(path.join(cache, entry.name, "INSTALLATION_COMPLETE"))) {
          return { passed: true, message: `Found ${entry.name} in ${cache}` };
        }
      }
      return { passed: false, message: `No installed Playwright browser found in ${cache}`, fix };
    } catch (err) {
      return { passed: false, message: "Cannot read the Playwright browser cache", detail: String(err), fix };
    }
  },
};
