import fs from "node:fs";
import path from "node:path";
import type { CheckPlugin } from "../types.js";

export const diskCheck: CheckPlugin = {
  id: "disk",
  name: "Free Disk Space",
  aliases: ["space"],
  description: "Verifies the filesystem containing the repo has at least `min_gb` of free disk space.",
  exampleToml: `[[check]]
type = "disk"
name = "At least 2 GB free disk space"
min_gb = 2
fix = "Free up disk space (e.g. docker system prune)"`,

  run(def, ctx) {
    const minGb = typeof def["min_gb"] === "number" ? def["min_gb"] : 1;
    const targetPath =
      typeof def["path"] === "string" ? path.resolve(ctx.cwd, def["path"]) : ctx.cwd;

    try {
      const stats = fs.statfsSync(targetPath);
      const freeBytes = Number(stats.bavail) * Number(stats.bsize);
      const freeGb = freeBytes / (1024 ** 3);
      if (freeGb >= minGb) {
        return {
          passed: true,
          message: `${freeGb.toFixed(1)} GB free (required >= ${minGb} GB)`,
        };
      }
      return {
        passed: false,
        message: `Only ${freeGb.toFixed(2)} GB free (required >= ${minGb} GB)`,
        fix: def.fix ?? `Free at least ${(minGb - freeGb).toFixed(2)} GB on ${targetPath}.`,
      };
    } catch (err) {
      return {
        passed: false,
        message: `Unable to read free disk space: ${err instanceof Error ? err.message : String(err)}`,
        fix: def.fix,
      };
    }
  },
};
