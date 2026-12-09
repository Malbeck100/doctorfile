import type { CheckDefinition, DoctorConfig } from "./types.js";

function stripComment(line: string): string {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inDouble && ch === "\\") {
      escaped = true;
      continue;
    }
    if (!inSingle && ch === '"') {
      inDouble = !inDouble;
    } else if (!inDouble && ch === "'") {
      inSingle = !inSingle;
    } else if (!inDouble && !inSingle && ch === "#") {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  let depthSquare = 0;
  let depthCurly = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (inDouble && ch === "\\") {
      current += ch;
      escaped = true;
      continue;
    }
    if (!inSingle && ch === '"') inDouble = !inDouble;
    else if (!inDouble && ch === "'") inSingle = !inSingle;
    else if (!inDouble && !inSingle) {
      if (ch === "[") depthSquare++;
      else if (ch === "]") depthSquare--;
      else if (ch === "{") depthCurly++;
      else if (ch === "}") depthCurly--;
      else if (ch === delimiter && depthSquare === 0 && depthCurly === 0) {
        parts.push(current);
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    parts.push(current);
  }
  return parts;
}

function parseValue(raw: string, lineNumber: number): unknown {
  const s = raw.trim();
  if (s.length === 0) {
    throw new Error(`TOML syntax error on line ${lineNumber}: empty value`);
  }
  if (s === "true") return true;
  if (s === "false") return false;

  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return JSON.parse(s) as string;
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1);
  }

  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ",").map((item) => parseValue(item, lineNumber));
  }

  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    const obj: Record<string, unknown> = {};
    if (!inner) return obj;
    for (const entry of splitTopLevel(inner, ",")) {
      const eq = entry.indexOf("=");
      if (eq === -1) {
        throw new Error(`TOML syntax error on line ${lineNumber}: invalid inline table entry "${entry}"`);
      }
      const k = entry.slice(0, eq).trim().replace(/^["']|["']$/g, "");
      const v = parseValue(entry.slice(eq + 1), lineNumber);
      obj[k] = v;
    }
    return obj;
  }

  const numClean = s.replace(/_/g, "");
  if (/^[+-]?\d+(\.\d+)?$/.test(numClean)) {
    return Number(numClean);
  }

  throw new Error(`TOML syntax error on line ${lineNumber}: unsupported value "${s}"`);
}

/**
 * Lightweight zero-dependency TOML parser covering `doctor.toml` / `Doctorfile`:
 * `[table]`, `[[array_of_tables]]`, strings, numbers, booleans, arrays, inline tables, comments.
 */
export function parseToml(source: string): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  let current: Record<string, unknown> = root;
  const lines = source.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNo = idx + 1;
    const cleaned = stripComment(lines[idx]!).trim();
    if (!cleaned) continue;

    if (cleaned.startsWith("[[") && cleaned.endsWith("]]")) {
      const tableName = cleaned.slice(2, -2).trim();
      if (!tableName) {
        throw new Error(`TOML syntax error on line ${lineNo}: empty [[table]] header`);
      }
      const existing = root[tableName];
      const nextTable: Record<string, unknown> = {};
      if (Array.isArray(existing)) {
        existing.push(nextTable);
      } else if (existing === undefined) {
        root[tableName] = [nextTable];
      } else {
        throw new Error(`TOML syntax error on line ${lineNo}: "${tableName}" is already a table`);
      }
      current = nextTable;
      continue;
    }

    if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
      const tableName = cleaned.slice(1, -1).trim();
      if (!tableName) {
        throw new Error(`TOML syntax error on line ${lineNo}: empty [table] header`);
      }
      const nextTable: Record<string, unknown> =
        root[tableName] && typeof root[tableName] === "object" && !Array.isArray(root[tableName])
          ? (root[tableName] as Record<string, unknown>)
          : {};
      root[tableName] = nextTable;
      current = nextTable;
      continue;
    }

    const eq = cleaned.indexOf("=");
    if (eq === -1) {
      throw new Error(`TOML syntax error on line ${lineNo}: expected "key = value", got "${cleaned}"`);
    }
    const key = cleaned.slice(0, eq).trim().replace(/^["']|["']$/g, "");
    const rawVal = cleaned.slice(eq + 1);
    current[key] = parseValue(rawVal, lineNo);
  }

  return root;
}

/**
 * Parse a `doctor.toml` string into a validated `DoctorConfig`.
 */
export function parseDoctorConfig(source: string): DoctorConfig {
  const parsed = parseToml(source);
  const rawMeta =
    parsed["meta"] && typeof parsed["meta"] === "object" && !Array.isArray(parsed["meta"])
      ? (parsed["meta"] as Record<string, unknown>)
      : undefined;

  const rawChecks = parsed["check"] ?? parsed["checks"] ?? [];
  if (!Array.isArray(rawChecks)) {
    throw new Error('Invalid doctor.toml: expected `[[check]]` array of tables.');
  }

  const checks: CheckDefinition[] = rawChecks.map((entry, idx) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid [[check]] entry at index ${idx}`);
    }
    const obj = entry as Record<string, unknown>;
    if (typeof obj["type"] !== "string" || obj["type"].trim().length === 0) {
      throw new Error(`[[check]] entry #${idx + 1} is missing required string field "type".`);
    }
    return obj as CheckDefinition;
  });

  return {
    meta: rawMeta
      ? {
          name: typeof rawMeta["name"] === "string" ? rawMeta["name"] : undefined,
          description:
            typeof rawMeta["description"] === "string" ? rawMeta["description"] : undefined,
        }
      : undefined,
    checks,
  };
}
