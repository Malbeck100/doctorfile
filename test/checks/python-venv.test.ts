import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it, type TestContext } from "node:test";
import { getCheck, parseDoctorConfig, runDoctor } from "../../src/index.js";
import type { CheckDefinition } from "../../src/types.js";

describe("Python virtual environment check", () => {
  let cwd: string;
  beforeEach(() => { cwd = mkdtempSync(path.join(tmpdir(), "doctorfile python ")); });
  afterEach(() => { rmSync(cwd, { recursive: true, force: true }); });

  function run(options: Partial<CheckDefinition> = {}, platform: NodeJS.Platform = "linux") {
    return getCheck("python-venv").run({ type: "python-venv", ...options },
      { cwd, env: {}, platform, timeoutMs: 2000 });
  }

  // Use real project layouts, but don't require a system Python or a particular Python version.
  function interpreter(t: TestContext, relative: string, stdout: string, stderr = "", error: Error | null = null) {
    const file = path.join(cwd, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, "");
    return t.mock.method(childProcess, "execFile", (
      bin: string, args: string[], options: childProcess.ExecFileOptions,
      callback: (error: Error | null, stdout: string, stderr: string) => void,
    ) => {
      assert.equal(bin, file);
      assert.deepEqual(args, ["--version"]);
      assert.equal(options.cwd, cwd);
      assert.equal(options.timeout, 2000);
      assert.ok(!options.shell);
      callback(error, stdout, stderr);
    });
  }

  it("does not use PATH or an activated environment for a missing or incomplete project venv", async (t) => {
    const exec = t.mock.method(childProcess, "execFile", () => assert.fail("unexpected interpreter"));
    assert.equal((await run()).passed, false);
    mkdirSync(path.join(cwd, ".venv"));
    const result = await run();
    assert.equal(result.passed, false);
    assert.match(result.fix ?? "", /-m venv/);
    assert.equal(exec.mock.callCount(), 0);
  });

  it("runs the project interpreter and checks the configured range", async (t) => {
    interpreter(t, ".venv/bin/python", "Python 3.12.4\n");
    const config = parseDoctorConfig(getCheck("python-venv").exampleToml);
    const report = await runDoctor({ cwd, platform: "linux", config, timeoutMs: 2000 });
    assert.equal(report.summary.pass, 1);
    assert.match(report.results[0]!.message, /3\.12\.4/);
    const result = await run({ version: ">=3.13", fix: "Use Python 3.13." });
    assert.equal(result.passed, false);
    assert.match(result.message, /3\.12\.4.*>=3\.13/);
    assert.equal(result.fix, "Use Python 3.13.");
  });

  it("accepts a Windows venv and a version on stderr without a range", async (t) => {
    interpreter(t, "venv/Scripts/python.exe", "", "Python 3.11.9\r\n");
    const result = await run({}, "win32");
    assert.equal(result.passed, true);
    assert.match(result.message, /3\.11\.9/);
  });

  it("recognizes a python3 executable on macOS", async (t) => {
    interpreter(t, "venv/bin/python3", "Python 3.10.8");
    assert.equal((await run({ version: ">=3.9, <3.11" }, "darwin")).passed, true);
  });

  it("rejects a failed process even if it printed a Python version", async (t) => {
    interpreter(t, ".venv/bin/python", "Python 3.12.0", "private output", new Error("exit 1"));
    const result = await run();
    assert.equal(result.passed, false);
    assert.ok(result.fix);
    assert.doesNotMatch(JSON.stringify(result), /private output/);
  });

  it("rejects an unrelated executable even without a range", async (t) => {
    interpreter(t, ".venv/bin/python", "v22.0.1");
    assert.equal((await run()).passed, false);
  });

  it("identifies invalid version constraints as configuration errors", async (t) => {
    interpreter(t, ".venv/bin/python", "Python 3.12.4");
    const result = await run({ version: "latest" });
    assert.equal(result.passed, false);
    assert.match(result.message, /invalid.*version/i);
  });
});
