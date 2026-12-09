import fs from "node:fs";
import path from "node:path";
import { getCheck } from "./checks/index.js";
import { parseDoctorConfig } from "./toml.js";
import type { CheckContext, CheckDefinition, CheckResult, DoctorConfig, DoctorReport } from "./types.js";

export interface RunDoctorOptions {
  cwd?: string;
  configPath?: string;
  config?: DoctorConfig;
  tags?: string[];
  timeoutMs?: number;
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
}

const DEFAULT_CONFIG_FILES = ["doctor.toml", "Doctorfile", ".doctor.toml"];

export function findDoctorFile(cwd: string): string | undefined {
  for (const name of DEFAULT_CONFIG_FILES) {
    const full = path.join(cwd, name);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return full;
    }
  }
  return undefined;
}

function defaultCheckName(def: CheckDefinition): string {
  if (def.name) return def.name;
  if (typeof def["bin"] === "string") return `${def.type}: ${def["bin"]}`;
  if (typeof def["url"] === "string") return `${def.type}: ${def["url"]}`;
  if (typeof def["path"] === "string") return `${def.type}: ${def["path"]}`;
  if (typeof def["var"] === "string") return `${def.type}: ${def["var"]}`;
  if (typeof def["port"] === "number") return `${def.type}: ${def["port"]}`;
  return def.type;
}

async function runSingleCheck(
  def: CheckDefinition,
  ctx: CheckContext,
  filterTags: Set<string>,
): Promise<CheckResult> {
  const name = defaultCheckName(def);
  const tags = Array.isArray(def.tags) ? def.tags.map(String) : [];
  const started = performance.now();

  if (filterTags.size > 0 && !tags.some((t) => filterTags.has(t))) {
    return {
      name,
      type: def.type,
      status: "SKIP",
      message: `Skipped (tag filter: ${[...filterTags].join(", ")})`,
      durationMs: 0,
      tags,
    };
  }

  if (Array.isArray(def.os) && def.os.length > 0 && !def.os.includes(ctx.platform)) {
    return {
      name,
      type: def.type,
      status: "SKIP",
      message: `Skipped on ${ctx.platform} (targets: ${def.os.join(", ")})`,
      durationMs: 0,
      tags,
    };
  }

  let plugin;
  try {
    plugin = getCheck(def.type);
  } catch (err) {
    return {
      name,
      type: def.type,
      status: "FAIL",
      message: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - started),
      tags,
    };
  }

  try {
    const outcome = await plugin.run(def, ctx);
    const durationMs = Math.round(performance.now() - started);
    if (outcome.passed) {
      return {
        name,
        type: plugin.id,
        status: "PASS",
        message: outcome.message,
        detail: outcome.detail,
        durationMs,
        tags,
      };
    }

    const severity = def.severity === "warn" ? "WARN" : "FAIL";
    return {
      name,
      type: plugin.id,
      status: severity,
      message: outcome.message,
      detail: outcome.detail,
      fix: outcome.fix ?? def.fix,
      durationMs,
      tags,
    };
  } catch (err) {
    return {
      name,
      type: plugin.id,
      status: def.severity === "warn" ? "WARN" : "FAIL",
      message: `Check threw unexpected error: ${err instanceof Error ? err.message : String(err)}`,
      fix: def.fix,
      durationMs: Math.round(performance.now() - started),
      tags,
    };
  }
}

/**
 * Execute all checks in a `doctor.toml` / `DoctorConfig` in parallel.
 */
export async function runDoctor(options: RunDoctorOptions = {}): Promise<DoctorReport> {
  const cwd = options.cwd ?? process.cwd();
  const started = performance.now();

  let config: DoctorConfig;
  let resolvedPath = options.configPath;

  if (options.config) {
    config = options.config;
  } else {
    resolvedPath = resolvedPath ? path.resolve(cwd, resolvedPath) : findDoctorFile(cwd);
    if (!resolvedPath || !fs.existsSync(resolvedPath)) {
      throw new Error(
        `No doctor.toml found in ${cwd}. Run "doctorfile init" to generate one automatically.`,
      );
    }
    config = parseDoctorConfig(fs.readFileSync(resolvedPath, "utf8"));
  }

  const ctx: CheckContext = {
    cwd,
    env: options.env ?? process.env,
    platform: options.platform ?? process.platform,
    timeoutMs: options.timeoutMs ?? 5000,
  };

  const filterTags = new Set((options.tags ?? []).map((t) => t.trim()).filter(Boolean));

  const results = await Promise.all(
    config.checks.map((def) => runSingleCheck(def, ctx, filterTags)),
  );

  const summary = {
    pass: results.filter((r) => r.status === "PASS").length,
    fail: results.filter((r) => r.status === "FAIL").length,
    warn: results.filter((r) => r.status === "WARN").length,
    skip: results.filter((r) => r.status === "SKIP").length,
  };

  return {
    configPath: resolvedPath,
    projectName: config.meta?.name,
    passed: summary.fail === 0,
    summary,
    durationMs: Math.round(performance.now() - started),
    results,
  };
}
