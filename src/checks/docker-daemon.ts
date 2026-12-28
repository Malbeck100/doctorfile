import { execFile, type ExecFileOptionsWithStringEncoding } from "node:child_process";
import { promisify } from "node:util";
import type { CheckPlugin } from "../types.js";

const execFileAsync = promisify(execFile);
type Probe = (file: string, args: string[], options: ExecFileOptionsWithStringEncoding) => Promise<{ stdout: string }>;

const defaultFix = "Start Docker Desktop or dockerd, then check your Docker context and access permissions with docker info.";

// The probe can be replaced by an offline fixture without needing Docker in CI.
export function createDockerDaemonCheck(probe: Probe = execFileAsync): CheckPlugin {
  return {
    id: "docker-daemon",
    name: "Docker Daemon Running Check",
    description: "Verifies the Docker CLI can reach its configured daemon.",
    exampleToml: `[[check]]
type = "docker-daemon"
name = "Docker daemon is reachable"`,

    async run(def, ctx) {
      try {
        const { stdout } = await probe("docker", ["info", "--format", "{{.ServerVersion}}"], {
          cwd: ctx.cwd,
          env: ctx.env,
          timeout: ctx.timeoutMs,
          encoding: "utf8",
          windowsHide: true,
          shell: false,
        });
        const version = stdout.trim();
        // Only report a version-shaped value, never raw Docker output.
        if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/.test(version)) {
          return {
            passed: false,
            message: "Docker did not report a server version",
            fix: def.fix ?? defaultFix,
          };
        }
        return { passed: true, message: `Docker daemon ${version} is reachable` };
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
          return {
            passed: false,
            message: "Docker CLI is not installed or not on PATH",
            fix: def.fix ?? "Install Docker and ensure it is available on your PATH.",
          };
        }
        return {
          passed: false,
          message: "Unable to reach the Docker daemon",
          fix: def.fix ?? defaultFix,
        };
      }
    },
  };
}

export const dockerDaemonCheck = createDockerDaemonCheck();
