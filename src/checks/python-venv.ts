import childProcess from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { extractVersion, formatSemVer, satisfiesVersion } from "../semver.js";
import type { CheckPlugin } from "../types.js";

export const pythonVenvCheck: CheckPlugin = {
  id: "python-venv",
  name: "Python Virtual Environment",
  description: "Checks the project's .venv or venv interpreter and an optional Python version range.",
  exampleToml: `[[check]]
type = "python-venv"
name = "Project Python"
version = ">=3.11, <4"`,

  async run(def, ctx) {
    const binaries = ctx.platform === "win32" ? ["Scripts/python.exe"] : ["bin/python", "bin/python3"];
    const interpreter = [".venv", "venv"]
      .flatMap((dir) => binaries.map((bin) => path.resolve(ctx.cwd, dir, bin)))
      .find(existsSync);
    const fix = def.fix ?? "Create or rebuild the environment with `python -m venv .venv`.";
    if (!interpreter) {
      return { passed: false, message: "No Python interpreter found in .venv or venv", fix };
    }

    const relative = path.relative(ctx.cwd, interpreter);
    let output: string;
    try {
      output = await new Promise<string>((resolve, reject) => {
        childProcess.execFile(interpreter, ["--version"], {
          cwd: ctx.cwd, env: ctx.env, timeout: ctx.timeoutMs, windowsHide: true,
        }, (error, stdout, stderr) => {
          if (error) reject(error);
          else resolve(`${stdout}\n${stderr}`);
        });
      });
    } catch {
      return { passed: false, message: `Could not run ${relative} --version`, fix };
    }

    const version = extractVersion(/^Python\s+\d+\.\d+(?:\.\d+)?/m.exec(output)?.[0] ?? "");
    if (!version) {
      return { passed: false, message: `${relative} did not report a Python version`, fix };
    }

    const found = `${relative} (Python ${formatSemVer(version)})`;
    const range = def["version"];
    if (range !== undefined) {
      try {
        if (typeof range !== "string" || !range.trim()) throw new Error();
        if (!satisfiesVersion(version, range)) {
          return {
            passed: false,
            message: `${found} does not satisfy ${range}`,
            fix: def.fix ?? `Recreate the environment with a Python version satisfying ${range}.`,
          };
        }
      } catch {
        return {
          passed: false,
          message: "Invalid Python version constraint",
          fix: def.fix ?? 'Use a SemVer range such as version = ">=3.11, <4".',
        };
      }
    }
    return { passed: true, message: found };
  },
};
