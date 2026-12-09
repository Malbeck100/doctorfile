import fs from "node:fs";
import path from "node:path";
import type { CheckPlugin } from "../types.js";

export const fileCheck: CheckPlugin = {
  id: "file",
  name: "Required File or Directory",
  aliases: ["path", "exists"],
  description: "Verifies a required file or directory exists (or does not exist) relative to the repo root.",
  exampleToml: `[[check]]
type = "file"
name = "Dependencies installed"
path = "node_modules"
kind = "dir"
fix = "Run npm install"`,

  run(def, ctx) {
    const relPath = typeof def["path"] === "string" ? def["path"] : undefined;
    if (!relPath) {
      return { passed: false, message: 'Missing required "path" field on file check.' };
    }
    const full = path.resolve(ctx.cwd, relPath);
    const kind = typeof def["kind"] === "string" ? def["kind"].toLowerCase() : "any";
    const exists = fs.existsSync(full);

    if (!exists) {
      return {
        passed: false,
        message: `"${relPath}" does not exist`,
        fix: def.fix ?? `Create or generate "${relPath}" before continuing.`,
      };
    }

    const stat = fs.statSync(full);
    if (kind === "file" && !stat.isFile()) {
      return {
        passed: false,
        message: `"${relPath}" exists but is not a regular file`,
        fix: def.fix,
      };
    }
    if ((kind === "dir" || kind === "directory") && !stat.isDirectory()) {
      return {
        passed: false,
        message: `"${relPath}" exists but is not a directory`,
        fix: def.fix,
      };
    }

    return {
      passed: true,
      message: `"${relPath}" found`,
    };
  },
};
