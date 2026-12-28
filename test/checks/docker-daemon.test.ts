import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDockerDaemonCheck, dockerDaemonCheck } from "../../src/checks/docker-daemon.js";
import { getCheck, listChecks } from "../../src/checks/index.js";
import { dockerDaemonCheck as exportedCheck } from "../../src/index.js";
import type { CheckContext } from "../../src/types.js";

const ctx: CheckContext = {
  cwd: process.cwd(),
  env: { DOCKER_CONTEXT: "fixture" },
  platform: process.platform,
  timeoutMs: 1234,
};
const def = { type: "docker-daemon" };

describe("Docker daemon check plugin", () => {
  it("is registered and exported", () => {
    assert.equal(getCheck("docker-daemon"), dockerDaemonCheck);
    assert.equal(exportedCheck, dockerDaemonCheck);
    assert.ok(listChecks().includes(dockerDaemonCheck));
  });

  for (const platform of ["linux", "darwin", "win32"] as const) {
    it(`probes the configured daemon without a shell on ${platform}`, async () => {
      const check = createDockerDaemonCheck(async (file, args, options) => {
        assert.equal(file, "docker");
        assert.deepEqual(args, ["info", "--format", "{{.ServerVersion}}"]);
        assert.deepEqual(options, {
          cwd: ctx.cwd,
          env: ctx.env,
          timeout: ctx.timeoutMs,
          encoding: "utf8",
          windowsHide: true,
          shell: false,
        });
        return { stdout: "27.4.0-beta.1\r\n" };
      });
      assert.deepEqual(await check.run(def, { ...ctx, platform }), {
        passed: true,
        message: "Docker daemon 27.4.0-beta.1 is reachable",
      });
    });
  }

  it("suggests installing Docker when the executable is missing", async () => {
    const check = createDockerDaemonCheck(async () => {
      throw Object.assign(new Error("private path"), { code: "ENOENT" });
    });
    const result = await check.run(def, ctx);
    assert.equal(result.passed, false);
    assert.match(result.message, /not installed or not on PATH/);
    assert.match(result.fix ?? "", /Install Docker/);
    assert.doesNotMatch(JSON.stringify(result), /private path/);
  });

  for (const code of [1, "ETIMEDOUT", "EACCES"]) {
    it(`gives a safe fix hint when the probe fails (${code})`, async () => {
      const check = createDockerDaemonCheck(async () => {
        throw Object.assign(new Error("secret connection URL"), { code });
      });
      const result = await check.run(def, ctx);
      assert.equal(result.passed, false);
      assert.match(result.fix ?? "", /Start Docker Desktop or dockerd/);
      assert.doesNotMatch(JSON.stringify(result), /secret/);
      assert.equal((await check.run({ ...def, fix: "Start local service" }, ctx)).fix, "Start local service");
    });
  }

  for (const stdout of ["", "unexpected private output"]) {
    it(`does not pass or echo invalid server output (${stdout.length} bytes)`, async () => {
      const check = createDockerDaemonCheck(async () => ({ stdout }));
      const result = await check.run(def, ctx);
      assert.equal(result.passed, false);
      assert.doesNotMatch(JSON.stringify(result), /private/);
      assert.match(result.fix ?? "", /docker info/);
    });
  }
});
