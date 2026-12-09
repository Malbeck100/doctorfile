import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { CheckPlugin } from "../types.js";

const execFileAsync = promisify(execFile);

export const gitCheck: CheckPlugin = {
  id: "git",
  name: "Git Repository Health",
  description: "Checks git repository presence, optional clean working tree, or required git hook.",
  exampleToml: `[[check]]
type = "git"
name = "Git repository initialized"
require_clean = false
fix = "Run git init or commit/stash pending changes"`,

  async run(def, ctx) {
    const requireClean = def["require_clean"] === true;
    const requireHook = typeof def["hook"] === "string" ? def["hook"] : undefined;

    try {
      const { stdout: topLevel } = await execFileAsync(
        "git",
        ["rev-parse", "--show-toplevel"],
        { cwd: ctx.cwd, timeout: ctx.timeoutMs, windowsHide: true },
      );
      const root = topLevel.trim();

      if (requireHook) {
        const hookPath = path.join(root, ".git", "hooks", requireHook);
        if (!fs.existsSync(hookPath)) {
          return {
            passed: false,
            message: `Git hook "${requireHook}" is not installed`,
            fix: def.fix ?? `Install the "${requireHook}" git hook (e.g. pre-commit install / husky).`,
          };
        }
      }

      if (requireClean) {
        const { stdout: status } = await execFileAsync(
          "git",
          ["status", "--porcelain"],
          { cwd: ctx.cwd, timeout: ctx.timeoutMs, windowsHide: true },
        );
        if (status.trim().length > 0) {
          return {
            passed: false,
            message: "Working tree has uncommitted changes",
            fix: def.fix ?? "Commit or stash your local changes.",
          };
        }
      }

      let branchName = "detached";
      try {
        const { stdout } = await execFileAsync("git", ["symbolic-ref", "--short", "HEAD"], {
          cwd: ctx.cwd,
          timeout: ctx.timeoutMs,
          windowsHide: true,
        });
        branchName = stdout.trim() || branchName;
      } catch {
        try {
          const { stdout } = await execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
            cwd: ctx.cwd,
            timeout: ctx.timeoutMs,
            windowsHide: true,
          });
          branchName = stdout.trim() || branchName;
        } catch {
          // unborn or detached HEAD without commits
        }
      }

      return {
        passed: true,
        message: `git repo OK (branch: ${branchName}${requireClean ? ", clean" : ""})`,
      };
    } catch {
      return {
        passed: false,
        message: "Not inside a Git repository (or git is not installed)",
        fix: def.fix ?? "Ensure git is installed and run inside a Git repository.",
      };
    }
  },
};
