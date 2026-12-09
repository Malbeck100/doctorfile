import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import { describe, it } from "node:test";
import { BUILTIN_CHECKS, getCheck, listChecks } from "../src/index.js";

const baseCtx = {
  cwd: process.cwd(),
  env: { SAMPLE_API_KEY: "present_val", EMPTY_KEY: "   " } as Record<string, string | undefined>,
  platform: process.platform,
  timeoutMs: 3000,
};

describe("Check plugin registry & built-in checks", () => {
  it("lists all built-in checks dynamically and resolves aliases", () => {
    assert.deepEqual(
      listChecks().map((c) => c.id),
      BUILTIN_CHECKS.map((c) => c.id),
    );
    assert.equal(getCheck("bin").id, "command");
    assert.equal(getCheck("url").id, "http");
    assert.throws(() => getCheck("unknown_check"), /Unknown check type/);
  });

  it("command check passes for node >= 20 and fails for missing binary", async () => {
    const cmd = getCheck("command");
    const ok = await cmd.run({ type: "command", bin: "node", version: ">=20.0.0" }, baseCtx);
    assert.equal(ok.passed, true);

    const bad = await cmd.run(
      { type: "command", bin: "definitely_nonexistent_bin_xyz_123" },
      baseCtx,
    );
    assert.equal(bad.passed, false);
  });

  it("env check validates presence, non-empty, and regex without leaking values", async () => {
    const env = getCheck("env");
    assert.equal((await env.run({ type: "env", var: "SAMPLE_API_KEY" }, baseCtx)).passed, true);
    assert.equal((await env.run({ type: "env", var: "EMPTY_KEY" }, baseCtx)).passed, false);
    assert.equal((await env.run({ type: "env", var: "MISSING_KEY" }, baseCtx)).passed, false);
    assert.equal(
      (await env.run({ type: "env", var: "SAMPLE_API_KEY", pattern: "^present_" }, baseCtx)).passed,
      true,
    );
  });

  it("file check detects existing files/dirs and missing paths", async () => {
    const file = getCheck("file");
    assert.equal((await file.run({ type: "file", path: "package.json", kind: "file" }, baseCtx)).passed, true);
    assert.equal((await file.run({ type: "file", path: "src", kind: "dir" }, baseCtx)).passed, true);
    assert.equal((await file.run({ type: "file", path: "does-not-exist.xyz" }, baseCtx)).passed, false);
  });

  it("port and tcp checks detect live listening sockets vs closed ports", async () => {
    const srv = net.createServer();
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const port = (srv.address() as { port: number }).port;

    try {
      const portPlugin = getCheck("port");
      assert.equal(
        (await portPlugin.run({ type: "port", port, expect: "open" }, baseCtx)).passed,
        true,
      );
      assert.equal(
        (await portPlugin.run({ type: "port", port, expect: "free" }, baseCtx)).passed,
        false,
      );

      const tcpPlugin = getCheck("tcp");
      assert.equal(
        (await tcpPlugin.run({ type: "tcp", host: "127.0.0.1", port }, baseCtx)).passed,
        true,
      );
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it("http check verifies expected status code against live server", async () => {
    const srv = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end("ok");
    });
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const port = (srv.address() as { port: number }).port;

    try {
      const httpPlugin = getCheck("http");
      assert.equal(
        (await httpPlugin.run({ type: "http", url: `http://127.0.0.1:${port}/health` }, baseCtx))
          .passed,
        true,
      );
      assert.equal(
        (
          await httpPlugin.run(
            { type: "http", url: `http://127.0.0.1:${port}/health`, expected_status: 204 },
            baseCtx,
          )
        ).passed,
        false,
      );
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it("disk and git checks pass inside this repository", async () => {
    assert.equal((await getCheck("disk").run({ type: "disk", min_gb: 0.01 }, baseCtx)).passed, true);
    assert.equal((await getCheck("git").run({ type: "git" }, baseCtx)).passed, true);
  });
});
