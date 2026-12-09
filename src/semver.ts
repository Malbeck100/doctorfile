export interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

/**
 * Extract the first semantic version (`X.Y.Z` or `X.Y`) from arbitrary CLI output,
 * e.g. "v22.17.0", "Python 3.12.7", "git version 2.45.1.windows.1".
 */
export function extractVersion(text: string): SemVer | undefined {
  const match = /(?<![0-9.])(\d+)\.(\d+)(?:\.(\d+))?/.exec(text);
  if (!match) return undefined;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] !== undefined ? Number(match[3]) : 0,
  };
}

export function formatSemVer(v: SemVer): string {
  return `${v.major}.${v.minor}.${v.patch}`;
}

export function compareSemVer(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function satisfiesSingle(version: SemVer, clause: string): boolean {
  const trimmed = clause.trim();
  if (!trimmed || trimmed === "*") return true;

  const opMatch = /^(>=|<=|>|<|==|=|\^|~)?\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(trimmed);
  if (!opMatch) {
    throw new Error(`Invalid version constraint "${trimmed}"`);
  }
  const op = opMatch[1] ?? "==";
  const target: SemVer = {
    major: Number(opMatch[2]),
    minor: opMatch[3] !== undefined ? Number(opMatch[3]) : 0,
    patch: opMatch[4] !== undefined ? Number(opMatch[4]) : 0,
  };

  const cmp = compareSemVer(version, target);
  switch (op) {
    case ">=":
      return cmp >= 0;
    case ">":
      return cmp > 0;
    case "<=":
      return cmp <= 0;
    case "<":
      return cmp < 0;
    case "=":
    case "==":
      if (opMatch[3] === undefined) return version.major === target.major;
      if (opMatch[4] === undefined)
        return version.major === target.major && version.minor === target.minor;
      return cmp === 0;
    case "^":
      if (target.major > 0) {
        return cmp >= 0 && version.major === target.major;
      }
      if (target.minor > 0) {
        return cmp >= 0 && version.major === 0 && version.minor === target.minor;
      }
      return cmp === 0;
    case "~":
      return cmp >= 0 && version.major === target.major && version.minor === target.minor;
    default:
      return false;
  }
}

/**
 * Evaluate comma-separated (or whitespace-separated) SemVer constraints,
 * e.g. ">=20.0.0, <24.0.0" or "^3.12".
 */
export function satisfiesVersion(version: SemVer, range: string): boolean {
  const clauses = range
    .split(/,|\s+(?=[<>=^~])/)
    .map((c) => c.trim())
    .filter(Boolean);
  return clauses.every((clause) => satisfiesSingle(version, clause));
}
