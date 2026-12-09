import net from "node:net";
import type { CheckPlugin } from "../types.js";

export const tcpCheck: CheckPlugin = {
  id: "tcp",
  name: "TCP Service Reachability",
  aliases: ["socket"],
  description: "Verifies a remote or local TCP host:port accepts connections within a timeout.",
  exampleToml: `[[check]]
type = "tcp"
name = "PostgreSQL reachable"
host = "127.0.0.1"
port = 5432
fix = "Start Postgres via docker compose up -d postgres"`,

  run(def, ctx) {
    const host = typeof def["host"] === "string" ? def["host"] : "127.0.0.1";
    const port = typeof def["port"] === "number" ? def["port"] : Number(def["port"]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { passed: false, message: 'Missing or invalid "port" (expected 1..65535).' };
    }
    const timeoutMs =
      typeof def["timeout_ms"] === "number" ? def["timeout_ms"] : Math.min(ctx.timeoutMs, 2000);

    return new Promise((resolve) => {
      const started = performance.now();
      const socket = net.createConnection({ host, port });
      const timer = setTimeout(() => {
        socket.destroy();
        resolve({
          passed: false,
          message: `Timed out connecting to ${host}:${port} after ${timeoutMs}ms`,
          fix: def.fix ?? `Ensure the service at ${host}:${port} is running and reachable.`,
        });
      }, timeoutMs);

      socket.once("connect", () => {
        clearTimeout(timer);
        const ms = Math.round(performance.now() - started);
        socket.destroy();
        resolve({ passed: true, message: `${host}:${port} reachable (${ms}ms)` });
      });

      socket.once("error", (err) => {
        clearTimeout(timer);
        socket.destroy();
        resolve({
          passed: false,
          message: `Cannot connect to ${host}:${port} (${err.message})`,
          fix: def.fix ?? `Start the service listening on ${host}:${port}.`,
        });
      });
    });
  },
};
