#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { listChecks } from "./checks/index.js";
import { generateDoctorToml } from "./init.js";
import { runDoctor } from "./runner.js";
import { ansi, padRight } from "./ui.js";

const VERSION = "0.1.0";

function printHelp(): void {
  console.log(`
${ansi.bold(ansi.cyan("doctorfile"))} ${ansi.dim(`v${VERSION}`)} — Declarative, cross-platform repository preflight checker (doctor.toml)

${ansi.bold("USAGE")}
  doctorfile [check] [options]
  doctorfile init [--force]
  doctorfile checks [--json]

${ansi.bold("COMMANDS")}
  ${ansi.cyan("check")} (default)   Run all checks in doctor.toml / Doctorfile in parallel
  ${ansi.cyan("init")}              Auto-detect repo toolchains and generate a starter doctor.toml
  ${ansi.cyan("checks")}            List all built-in check plugins and TOML examples

${ansi.bold("OPTIONS (check)")}
  -f, --file <path>      Path to doctor.toml (auto-discovers doctor.toml / Doctorfile)
  -t, --tag <tag>        Only run checks matching tag (repeatable)
      --timeout-ms <ms>  Default per-check timeout in ms (default: 5000)
      --json             Machine-readable JSON output for CI
  -h, --help             Show this help message
  -v, --version          Show CLI version

${ansi.bold("EXAMPLES")}
  npx doctorfile init
  npx doctorfile
  npx doctorfile --tag toolchain --json
`);
}

async function cmdChecks(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    console.log("Usage: doctorfile checks [--json]");
    return 0;
  }

  const checks = listChecks();
  if (values.json) {
    console.log(
      JSON.stringify(
        checks.map((c) => ({
          id: c.id,
          name: c.name,
          aliases: c.aliases ?? [],
          description: c.description,
        })),
        null,
        2,
      ),
    );
    return 0;
  }

  console.log(ansi.bold("\nBuilt-in Preflight Check Plugins\n"));
  for (const c of checks) {
    const aliasText = c.aliases?.length ? ansi.dim(` (aliases: ${c.aliases.join(", ")})`) : "";
    console.log(`  ${ansi.cyan(padRight(c.id, 14))}${ansi.bold(c.name)}${aliasText}`);
    console.log(`  ${" ".repeat(14)}${ansi.dim(c.description)}\n`);
  }
  return 0;
}

async function cmdInit(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      file: { type: "string", short: "f", default: "doctor.toml" },
      force: { type: "boolean", default: false },
      stdout: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    console.log("Usage: doctorfile init [--file doctor.toml] [--force] [--stdout]");
    return 0;
  }

  const content = generateDoctorToml(process.cwd());
  if (values.stdout) {
    console.log(content);
    return 0;
  }

  const target = path.resolve(process.cwd(), values.file!);
  if (fs.existsSync(target) && !values.force) {
    throw new Error(`${values.file} already exists. Pass --force to overwrite.`);
  }
  fs.writeFileSync(target, content, "utf8");
  console.log(`${ansi.green("✓")} Created ${ansi.bold(values.file!)}`);
  console.log(`  Run ${ansi.cyan("doctorfile")} to execute your preflight checks.`);
  return 0;
}

async function cmdCheck(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      file: { type: "string", short: "f" },
      tag: { type: "string", short: "t", multiple: true },
      "timeout-ms": { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    printHelp();
    return 0;
  }

  const report = await runDoctor({
    configPath: values.file,
    tags: values.tag,
    timeoutMs: values["timeout-ms"] !== undefined ? Number(values["timeout-ms"]) : undefined,
  });

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
    return report.passed ? 0 : 1;
  }

  const title = report.projectName ? ` (${report.projectName})` : "";
  console.log(`\n${ansi.bold(ansi.cyan("doctorfile"))}${title}\n`);

  for (const r of report.results) {
    const badge =
      r.status === "PASS"
        ? ansi.green("PASS")
        : r.status === "FAIL"
          ? ansi.red("FAIL")
          : r.status === "WARN"
            ? ansi.yellow("WARN")
            : ansi.dim("SKIP");
    console.log(
      `  ${badge}  ${padRight(r.name, 34)} ${r.message} ${ansi.dim(`(${r.durationMs}ms)`)}`,
    );
    if (r.fix && (r.status === "FAIL" || r.status === "WARN")) {
      console.log(`        ${ansi.yellow("↳")} ${r.fix}`);
    }
  }

  console.log();
  const verdict = report.passed
    ? ansi.green(ansi.bold("READY"))
    : ansi.red(ansi.bold("PREFLIGHT FAILED"));
  console.log(
    `  ${verdict}  ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.warn} warnings, ${report.summary.skip} skipped ${ansi.dim(`(${report.durationMs}ms)`)}\n`,
  );

  return report.passed ? 0 : 1;
}

async function main(): Promise<void> {
  const [first, ...rest] = process.argv.slice(2);
  if (first === "-h" || first === "--help" || first === "help") {
    printHelp();
    process.exit(0);
  }
  if (first === "-v" || first === "--version") {
    console.log(VERSION);
    process.exit(0);
  }

  let code = 0;
  if (first === "init") {
    code = await cmdInit(rest);
  } else if (first === "checks") {
    code = await cmdChecks(rest);
  } else if (first === "check") {
    code = await cmdCheck(rest);
  } else {
    code = await cmdCheck(process.argv.slice(2));
  }

  process.exit(code);
}

main().catch((err) => {
  console.error(ansi.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
  process.exit(1);
});
