#!/usr/bin/env node
/**
 * Scaffolds a new preflight check plugin and unit test file.
 * Usage: npm run new-check -- <check-id>
 * Example: npm run new-check -- redis
 */
import fs from "node:fs";
import path from "node:path";

const id = process.argv[2];
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
  console.error("Usage: npm run new-check -- <lowercase-check-id>");
  console.error("Example: npm run new-check -- redis");
  process.exit(1);
}

const camel = id.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
const displayName = id
  .split("-")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(" ");

const checkPath = path.resolve("src", "checks", `${id}.ts`);
const testDir = path.resolve("test", "checks");
const testPath = path.resolve(testDir, `${id}.test.ts`);

if (fs.existsSync(checkPath)) {
  console.error(`Check file already exists: ${checkPath}`);
  process.exit(1);
}

const checkTemplate = `import type { CheckPlugin } from "../types.js";

export const ${camel}Check: CheckPlugin = {
  id: "${id}",
  name: "${displayName}",
  description: "TODO: Describe what this ${displayName} preflight check validates.",
  exampleToml: \`[[check]]
type = "${id}"
name = "${displayName} ready"\`,

  async run(def, _ctx) {
    // TODO: Implement the ${displayName} check using Node.js built-ins (zero runtime deps).
    return {
      passed: true,
      message: \`\${def.name ?? "${displayName}"} OK\`,
    };
  },
};
`;

const testTemplate = `import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ${camel}Check } from "../../src/checks/${id}.js";

describe("${displayName} check plugin", () => {
  it("runs cleanly", async () => {
    const res = await ${camel}Check.run(
      { type: "${id}" },
      { cwd: process.cwd(), env: {}, platform: process.platform, timeoutMs: 2000 },
    );
    assert.equal(typeof res.passed, "boolean");
    assert.ok(res.message.length > 0);
  });
});
`;

fs.mkdirSync(testDir, { recursive: true });
fs.writeFileSync(checkPath, checkTemplate, "utf8");
fs.writeFileSync(testPath, testTemplate, "utf8");
console.log(`Created src/checks/${id}.ts and test/checks/${id}.test.ts`);
console.log(`Register ${camel}Check in src/checks/index.ts & src/index.ts, then run: npm test`);
