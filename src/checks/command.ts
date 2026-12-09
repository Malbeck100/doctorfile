import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { extractVersion, formatSemVer, satisfiesVersion } from "../semver.js";
import type { CheckPlugin } from "../types.js";

const execFileAsync = promisify(execFile);

export const commandCheck: CheckPlugin = {
  id: "command",
  name: "CLI Command & Version",
  aliases: ["cmd", "bin", "tool"],
  description: "Verifies a CLI binary is installed on PATH and optionally matches a SemVer constraint.",
  exampleToml: `[[check]]
type = "command"
name = "Node.js >= 20"
bin = "node"
args = ["--version"]
version = ">=20.0.0"
fix = "Install Node.js 20+ from https://nodejs.org"`,

  async run(def, ctx) {
    const bin = typeof def["bin"] === "string" ? def["bin"] : undefined;
    if (!bin) {
      return { passed: false, message: 'Missing required "bin" field on command check.' };
    }

    const args = Array.isArray(def["args"])
      ? def["args"].map(String)
      : ["--version"];
    const versionRange = typeof def["version"] === "string" ? def["version"] : undefined;

    try {
      const { stdout, stderr } = await execFileAsync(bin, args, {
        cwd: ctx.cwd,
        timeout: ctx.timeoutMs,
        windowsHide: true,
        shell: ctx.platform === "win32",
      });
      const output = `${stdout}\n${stderr}`.trim();

      if (!versionRange) {
        const ver = extractVersion(output);
        return {
          passed: true,
          message: ver ? `${bin} ${formatSemVer(ver)} found` : `${bin} found`,
        };
      }

      const detected = extractVersion(output);
      if (!detected) {
        return {
          passed: false,
          message: `Could not parse version from \`${bin} ${args.join(" ")}\``,
          detail: output.slice(0, 120),
          fix: def.fix ?? `Ensure \`${bin} ${args.join(" ")}\` outputs a semantic version.`,
        };
      }

      if (!satisfiesVersion(detected, versionRange)) {
        return {
          passed: false,
          message: `${bin} ${formatSemVer(detected)} does not satisfy ${versionRange}`,
          fix: def.fix ?? `Upgrade ${bin} to satisfy ${versionRange}.`,
        };
      }

      return {
        passed: true,
        message: `${bin} ${formatSemVer(detected)} (satisfies ${versionRange})`,
      };
    } catch {
      return {
        passed: false,
        message: `"${bin}" is not installed or not on PATH`,
        fix: def.fix ?? `Install "${bin}" and ensure it is available on your PATH.`,
      };
    }
  },
};
