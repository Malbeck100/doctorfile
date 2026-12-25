import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CheckContext, CheckDefinition, CheckOutcome, CheckPlugin } from "../types.js";

async function queryGpus(ctx: CheckContext): Promise<string> {
  const { stdout } = await promisify(execFile)(
    "nvidia-smi",
    ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
    { cwd: ctx.cwd, env: ctx.env, timeout: ctx.timeoutMs, windowsHide: true },
  );
  return stdout;
}

export async function checkGpuMemory(
  def: CheckDefinition,
  ctx: CheckContext,
  query = queryGpus,
): Promise<CheckOutcome> {
  const min = def.min_vram_gb === undefined ? 0 : def.min_vram_gb;
  if (typeof min !== "number" || !Number.isFinite(min) || min < 0) {
    return { passed: false, message: "min_vram_gb must be a non-negative number." };
  }

  let output: string;
  try {
    output = await query(ctx);
  } catch {
    return {
      passed: false,
      message: "Could not query NVIDIA GPUs with nvidia-smi.",
      fix: def.fix ?? "Check the NVIDIA driver and run nvidia-smi from your terminal.",
    };
  }

  // memory.total is in MiB. A single GPU must meet the threshold on its own.
  let best: { name: string; mib: number } | undefined;
  for (const row of output.split(/\r?\n/)) {
    const match = /^(.+),\s*(\d+)$/.exec(row.trim());
    if (!match) continue;
    const mib = Number(match[2]);
    if (Number.isSafeInteger(mib) && mib > (best?.mib ?? 0)) {
      best = { name: match[1]!.trim(), mib };
    }
  }
  if (!best) {
    return {
      passed: false,
      message: "nvidia-smi reported no GPU with a valid VRAM size.",
      fix: def.fix ?? "Check that nvidia-smi lists a GPU and its total memory.",
    };
  }

  const message = `${best.name}: ${best.mib} MiB VRAM (required >= ${min} GiB)`;
  if (best.mib >= min * 1024) return { passed: true, message };
  return { passed: false, message, fix: def.fix ?? `Use a GPU with at least ${min} GiB of VRAM.` };
}

export const nvidiaGpuCheck: CheckPlugin = {
  id: "nvidia-gpu",
  name: "NVIDIA GPU & VRAM Check",
  description: "Checks that at least one NVIDIA GPU has enough total VRAM.",
  exampleToml: `[[check]]
type = "nvidia-gpu"
min_vram_gb = 8`,
  run: checkGpuMemory,
};
