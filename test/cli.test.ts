import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import { BUILTIN_CHECKS } from "../src/index.js";

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(process.cwd(), "dist", "cli.js");

async function runCli(args: string[]): Promise<{ stdout: string; stderr: string; code: number }> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [CLI_PATH, ...args], {
      env: { ...process.env, NO_COLOR: "1" },
    });
    return { stdout, stderr, code: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    return { stdout: e.stdout ?? "", stderr: e.stderr ?? "", code: e.code ?? 1 };
  }
}

describe("CLI end-to-end", () => {
  it("lists built-in check plugins dynamically as JSON", async () => {
    const { stdout, code } = await runCli(["checks", "--json"]);
    assert.equal(code, 0);
    const parsed = JSON.parse(stdout) as Array<{ id: string }>;
    assert.equal(parsed.length, BUILTIN_CHECKS.length);
    assert.ok(parsed.some((c) => c.id === "command"));
  });

  it("dogfoods its own doctor.toml with exit code 0", async () => {
    const { stdout, code } = await runCli(["--json"]);
    assert.equal(code, 0);
    const report = JSON.parse(stdout) as { passed: boolean; summary: { fail: number } };
    assert.equal(report.passed, true);
    assert.equal(report.summary.fail, 0);
  });

  it("prints generated starter TOML via init --stdout", async () => {
    const { stdout, code } = await runCli(["init", "--stdout"]);
    assert.equal(code, 0);
    assert.match(stdout, /\[\[check\]\]/);
    assert.match(stdout, /bin = "node"/);
  });
});
