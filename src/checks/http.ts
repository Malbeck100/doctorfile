import type { CheckPlugin } from "../types.js";

export const httpCheck: CheckPlugin = {
  id: "http",
  name: "HTTP Health Endpoint",
  aliases: ["url"],
  description: "Sends an HTTP request to a local or remote endpoint and checks the expected status code.",
  exampleToml: `[[check]]
type = "http"
name = "Local API healthcheck"
url = "http://127.0.0.1:8080/health"
expected_status = 200
fix = "Start the backend server before running tests"`,

  async run(def, ctx) {
    const url = typeof def["url"] === "string" ? def["url"] : undefined;
    if (!url) {
      return { passed: false, message: 'Missing required "url" field on http check.' };
    }
    const method = typeof def["method"] === "string" ? def["method"].toUpperCase() : "GET";
    const expected =
      typeof def["expected_status"] === "number" ? def["expected_status"] : 200;
    const timeoutMs = typeof def["timeout_ms"] === "number" ? def["timeout_ms"] : ctx.timeoutMs;

    try {
      const res = await fetch(url, {
        method,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === expected) {
        return { passed: true, message: `${method} ${url} → HTTP ${res.status}` };
      }
      return {
        passed: false,
        message: `${method} ${url} returned HTTP ${res.status} (expected ${expected})`,
        fix: def.fix ?? `Verify the service at ${url} is healthy and returning HTTP ${expected}.`,
      };
    } catch (err) {
      return {
        passed: false,
        message: `Request to ${url} failed: ${err instanceof Error ? err.message : String(err)}`,
        fix: def.fix ?? `Ensure ${url} is reachable and running.`,
      };
    }
  },
};
