/**
 * Web server smoke tests.
 *
 * Tests the Hono app directly by creating a lightweight Bun.serve instance,
 * avoiding the full startServer() which requires a real project directory.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { app } from "../src/server";

describe("Web server smoke tests", () => {
  let server: { stop: () => void } | null = null;
  let port: number;

  beforeAll(() => {
    server = Bun.serve({
      fetch: app.fetch,
      port: 0, // OS-assigned port
    });
    port = server.port;
  });

  afterAll(() => {
    server?.stop();
  });

  test("server starts and listens on a port", () => {
    expect(server).toBeDefined();
    expect(port).toBeGreaterThan(0);
    expect(typeof server!.stop).toBe("function");
  });

  test("server responds to HTTP GET /", async () => {
    const response = await fetch(`http://localhost:${port}/`);
    expect(response.status).toBe(200);
  });
});
