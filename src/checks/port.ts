import net from "node:net";
import type { CheckPlugin } from "../types.js";

function probeTcp(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);

    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(false);
    });
  });
}

export const portCheck: CheckPlugin = {
  id: "port",
  name: "Local TCP Port (Free or Listening)",
  description: 'Asserts a local TCP port is either "free" (available for a dev server) or "open" (service listening).',
  exampleToml: `[[check]]
type = "port"
name = "Dev server port 3000 is free"
port = 3000
expect = "free"
fix = "Stop the process currently listening on port 3000"`,

  async run(def, ctx) {
    const port = typeof def["port"] === "number" ? def["port"] : Number(def["port"]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { passed: false, message: 'Missing or invalid "port" (expected 1..65535).' };
    }
    const host = typeof def["host"] === "string" ? def["host"] : "127.0.0.1";
    const expect = typeof def["expect"] === "string" ? def["expect"].toLowerCase() : "free";
    const timeoutMs =
      typeof def["timeout_ms"] === "number" ? def["timeout_ms"] : Math.min(ctx.timeoutMs, 1500);

    const isListening = await probeTcp(host, port, timeoutMs);

    if (expect === "open" || expect === "listening") {
      return isListening
        ? { passed: true, message: `${host}:${port} is listening` }
        : {
            passed: false,
            message: `${host}:${port} is not listening`,
            fix: def.fix ?? `Start the service expected on ${host}:${port}.`,
          };
    }

    return !isListening
      ? { passed: true, message: `${host}:${port} is free` }
      : {
          passed: false,
          message: `${host}:${port} is already in use`,
          fix: def.fix ?? `Free port ${port} or configure a different port.`,
        };
  },
};
