import type { CheckPlugin } from "../types.js";
import { commandCheck } from "./command.js";
import { diskCheck } from "./disk.js";
import { dockerDaemonCheck } from "./docker-daemon.js";
import { envCheck } from "./env.js";
import { fileCheck } from "./file.js";
import { gitCheck } from "./git.js";
import { httpCheck } from "./http.js";
import { playwrightBrowsersCheck } from "./playwright-browsers.js";
import { portCheck } from "./port.js";
import { tcpCheck } from "./tcp.js";

/**
 * Built-in preflight check plugins.
 * To add a new check, create `src/checks/<name>.ts` and register it here.
 */
export const BUILTIN_CHECKS: readonly CheckPlugin[] = [
  commandCheck,
  playwrightBrowsersCheck,
  portCheck,
  httpCheck,
  envCheck,
  fileCheck,
  tcpCheck,
  diskCheck,
  dockerDaemonCheck,
  gitCheck,
];

const registry = new Map<string, CheckPlugin>();

function indexCheck(plugin: CheckPlugin): void {
  registry.set(plugin.id.toLowerCase(), plugin);
  for (const alias of plugin.aliases ?? []) {
    registry.set(alias.toLowerCase(), plugin);
  }
}

for (const plugin of BUILTIN_CHECKS) {
  indexCheck(plugin);
}

export function registerCheck(plugin: CheckPlugin): void {
  indexCheck(plugin);
}

export function getCheck(idOrAlias: string): CheckPlugin {
  const found = registry.get(idOrAlias.trim().toLowerCase());
  if (!found) {
    const available = listChecks()
      .map((c) => c.id)
      .join(", ");
    throw new Error(`Unknown check type "${idOrAlias}". Available checks: ${available}`);
  }
  return found;
}

export function listChecks(): CheckPlugin[] {
  const seen = new Set<string>();
  const out: CheckPlugin[] = [];
  for (const p of registry.values()) {
    if (!seen.has(p.id)) {
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}
