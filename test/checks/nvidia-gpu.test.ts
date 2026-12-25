import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkGpuMemory } from "../../src/checks/nvidia-gpu.js";
import { getCheck, nvidiaGpuCheck, parseDoctorConfig } from "../../src/index.js";

const ctx = { cwd: process.cwd(), env: {}, platform: process.platform, timeoutMs: 1000 };
const def = { type: "nvidia-gpu", min_vram_gb: 8 };

describe("NVIDIA GPU check", () => {
  it("registers the exported check and accepts an exact match on a later device", async () => {
    assert.equal(getCheck(def.type), nvidiaGpuCheck);
    const [example] = parseDoctorConfig(nvidiaGpuCheck.exampleToml).checks;
    assert.deepEqual(example, def);
    const result = await checkGpuMemory(def, ctx, async () => "Small, 4096\r\nLarge, 8192\r\n");
    assert.equal(result.passed, true);
    assert.match(result.message, /Large: 8192 MiB/);
  });

  it("does not pool VRAM or round a device up to the minimum", async () => {
    const result = await checkGpuMemory(def, ctx, async () => "First, 8191\nSecond, 4096");
    assert.equal(result.passed, false);
    assert.match(result.fix ?? "", /8 GiB/);
  });

  it("allows a presence check and skips unavailable memory readings", async () => {
    const result = await checkGpuMemory({ type: def.type }, ctx, async () => "A, [N/A]\nB, 512");
    assert.equal(result.passed, true);
    assert.match(result.message, /B: 512 MiB/);
  });

  it("fails for empty or malformed output", async () => {
    for (const text of ["", "No devices were found", "Unknown, [N/A]", "Bad, 9000x", "Zero, 0"]) {
      assert.equal((await checkGpuMemory(def, ctx, async () => text)).passed, false);
    }
  });

  it("rejects invalid limits before running the command", async () => {
    let queries = 0;
    for (const min_vram_gb of [-1, "8", NaN, Infinity]) {
      const result = await checkGpuMemory({ ...def, min_vram_gb }, ctx, async () => {
        queries++;
        return "GPU, 8192";
      });
      assert.equal(result.passed, false);
      assert.match(result.message, /min_vram_gb/);
    }
    assert.equal(queries, 0);
  });

  it("keeps the configured fix and omits process error output", async () => {
    const fix = "Select a GPU runner";
    const result = await checkGpuMemory({ ...def, fix }, ctx, async () => {
      throw new Error("private process output");
    });
    assert.equal(result.passed, false);
    assert.equal(result.fix, fix);
    assert.doesNotMatch(result.message, /private process output/);
  });
});
