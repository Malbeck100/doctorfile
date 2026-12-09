import type { CheckPlugin } from "../types.js";

export const envCheck: CheckPlugin = {
  id: "env",
  name: "Environment Variable Presence",
  aliases: ["envvar"],
  description:
    "Checks that required environment variable names are present in process.env without printing secret values.",
  exampleToml: `[[check]]
type = "env"
name = "DATABASE_URL is configured"
var = "DATABASE_URL"
non_empty = true
fix = "Export DATABASE_URL in your shell before running the app"`,

  run(def, ctx) {
    const vars: string[] = [];
    if (typeof def["var"] === "string") vars.push(def["var"]);
    if (Array.isArray(def["vars"])) {
      for (const v of def["vars"]) {
        if (typeof v === "string") vars.push(v);
      }
    }
    if (vars.length === 0) {
      return { passed: false, message: 'Missing required "var" or "vars" field on env check.' };
    }

    const nonEmpty = def["non_empty"] !== false;
    const pattern = typeof def["pattern"] === "string" ? new RegExp(def["pattern"]) : undefined;

    const missing: string[] = [];
    const mismatched: string[] = [];

    for (const key of vars) {
      const val = ctx.env[key];
      if (val === undefined || (nonEmpty && val.trim().length === 0)) {
        missing.push(key);
      } else if (pattern && !pattern.test(val)) {
        mismatched.push(key);
      }
    }

    if (missing.length > 0) {
      return {
        passed: false,
        message: `Missing environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`,
        fix: def.fix ?? `Export ${missing.join(", ")} in your shell environment.`,
      };
    }

    if (mismatched.length > 0) {
      return {
        passed: false,
        message: `Environment variable${mismatched.length > 1 ? "s" : ""} failed format check: ${mismatched.join(", ")}`,
        fix: def.fix ?? `Ensure ${mismatched.join(", ")} matches ${pattern?.source}.`,
      };
    }

    return {
      passed: true,
      message: `${vars.join(", ")} set`,
    };
  },
};
