import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateDoctorToml, parseDoctorConfig, runDoctor } from "../src/index.js";

describe("runDoctor parallel engine & init generator", () => {
  it("runs checks in parallel with tag filtering, OS filtering, and severity=warn", async () => {
    const report = await runDoctor({
      config: {
        meta: { name: "test-app" },
        checks: [
          { type: "command", name: "Node", bin: "node", version: ">=20.0.0", tags: ["toolchain"] },
          {
            type: "env",
            name: "Optional token",
            var: "NOT_SET_XYZ",
            severity: "warn",
            tags: ["toolchain"],
          },
          { type: "file", name: "Skipped tag", path: "package.json", tags: ["other"] },
          {
            type: "file",
            name: "Wrong OS",
            path: "package.json",
            tags: ["toolchain"],
            os: ["nonexistent-os"],
          },
        ],
      },
      tags: ["toolchain"],
      env: {},
    });

    assert.equal(report.passed, true);
    assert.equal(report.summary.pass, 1);
    assert.equal(report.summary.warn, 1);
    assert.equal(report.summary.skip, 2);
    assert.equal(report.summary.fail, 0);
  });

  it("auto-generates a valid doctor.toml via generateDoctorToml", () => {
    const toml = generateDoctorToml(process.cwd());
    const parsed = parseDoctorConfig(toml);
    assert.ok(parsed.checks.some((c) => c.type === "command" && c["bin"] === "node"));
    assert.ok(parsed.checks.some((c) => c.type === "command" && c["bin"] === "git"));
  });
});
