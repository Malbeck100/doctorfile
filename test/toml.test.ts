import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDoctorConfig, parseToml } from "../src/index.js";

describe("TOML parser", () => {
  it("parses [meta], [[check]], comments, arrays, booleans, numbers, and inline tables", () => {
    const src = `
# Project preflight
[meta]
name = "demo-service"
description = "Preflight # not a comment"

[[check]]
type = "command"
name = 'Node.js >= 20'
bin = "node"
args = ["--version"]
version = ">=20.0.0"
tags = ["toolchain", "ci"]

[[check]]
type = "port"
port = 5432
expect = "open"
extra = { retries = 3, strict = true }
`;
    const parsed = parseToml(src);
    assert.equal((parsed["meta"] as Record<string, unknown>)["name"], "demo-service");
    assert.equal(
      (parsed["meta"] as Record<string, unknown>)["description"],
      "Preflight # not a comment",
    );

    const cfg = parseDoctorConfig(src);
    assert.equal(cfg.meta?.name, "demo-service");
    assert.equal(cfg.checks.length, 2);
    assert.deepEqual(cfg.checks[0]?.tags, ["toolchain", "ci"]);
    assert.equal(cfg.checks[1]?.["port"], 5432);
    assert.deepEqual(cfg.checks[1]?.["extra"], { retries: 3, strict: true });
  });

  it("throws descriptive errors on malformed TOML or missing check type", () => {
    assert.throws(() => parseDoctorConfig('[[check]]\nname = "no type"'), /missing required string field "type"/);
    assert.throws(() => parseToml("bad line without equals"), /TOML syntax error/);
  });
});
