export type CheckStatus = "PASS" | "FAIL" | "WARN" | "SKIP";

export type CheckSeverity = "error" | "warn";

export interface CheckDefinition {
  /** Plugin check type (e.g. "command", "port", "http", "env", "file", "tcp", "disk", "git") */
  type: string;
  /** Human-readable check label */
  name?: string;
  /** Optional severity when check fails (default: "error") */
  severity?: CheckSeverity;
  /** Optional actionable remediation shown on failure */
  fix?: string;
  /** Optional tags for filtering via `--tag <name>` */
  tags?: string[];
  /** Optional OS filter (e.g. ["linux", "darwin", "win32"]) */
  os?: string[];
  /** Plugin-specific configuration keys */
  [key: string]: unknown;
}

export interface DoctorConfig {
  meta?: {
    name?: string;
    description?: string;
  };
  checks: CheckDefinition[];
}

export interface CheckContext {
  cwd: string;
  env: Record<string, string | undefined>;
  platform: NodeJS.Platform;
  timeoutMs: number;
}

export interface CheckOutcome {
  passed: boolean;
  message: string;
  detail?: string;
  fix?: string;
}

export interface CheckPlugin {
  /** Canonical lowercase check ID (e.g. "command", "port", "postgres") */
  readonly id: string;
  /** Human-readable check name */
  readonly name: string;
  /** Short description of what this check validates */
  readonly description: string;
  /** Optional CLI/TOML aliases */
  readonly aliases?: readonly string[];
  /** Example `[[check]]` TOML snippet */
  readonly exampleToml: string;
  /** Execute the check against a definition and runtime context */
  run(def: CheckDefinition, ctx: CheckContext): Promise<CheckOutcome> | CheckOutcome;
}

export interface CheckResult {
  name: string;
  type: string;
  status: CheckStatus;
  message: string;
  detail?: string;
  fix?: string;
  durationMs: number;
  tags: string[];
}

export interface DoctorReport {
  configPath?: string;
  projectName?: string;
  passed: boolean;
  summary: {
    pass: number;
    fail: number;
    warn: number;
    skip: number;
  };
  durationMs: number;
  results: CheckResult[];
}
