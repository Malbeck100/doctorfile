import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractVersion, formatSemVer, satisfiesVersion } from "../src/index.js";

describe("SemVer extraction & range evaluation", () => {
  it("extracts versions from real-world CLI outputs", () => {
    assert.equal(formatSemVer(extractVersion("v22.17.0")!), "22.17.0");
    assert.equal(formatSemVer(extractVersion("Python 3.12.7")!), "3.12.7");
    assert.equal(formatSemVer(extractVersion("git version 2.45.1.windows.1")!), "2.45.1");
    assert.equal(formatSemVer(extractVersion("go version go1.23 linux/amd64")!), "1.23.0");
    assert.equal(extractVersion("no numbers here"), undefined);
  });

  it("evaluates >=, <, ^, ~, ==, and compound ranges", () => {
    const v = { major: 22, minor: 17, patch: 0 };
    assert.equal(satisfiesVersion(v, ">=20.0.0"), true);
    assert.equal(satisfiesVersion(v, ">=20.0.0, <24.0.0"), true);
    assert.equal(satisfiesVersion(v, ">=24.0.0"), false);
    assert.equal(satisfiesVersion(v, "^22.0.0"), true);
    assert.equal(satisfiesVersion(v, "^20.0.0"), false);
    assert.equal(satisfiesVersion(v, "~22.17.0"), true);
    assert.equal(satisfiesVersion(v, "~22.16.0"), false);
    assert.equal(satisfiesVersion(v, "22"), true);
  });
});
