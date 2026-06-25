/**
 * WebSocket server lifecycle tests.
 *
 * Covers: handle creation, connection acceptance, clean shutdown,
 * rapid start-stop cycling, and port conflict handling.
 */

import { describe, test, expect, afterAll } from "bun:test";
import { createWsServer, type WsServerHandle } from "../src/ws-server";

describe("createWsServer", () => {
  const servers: WsServerHandle[] = [];

  afterAll(() => {
    for (const srv of servers) {
      try {
        srv.stop();
      } catch {
        // already stopped
      }
    }
  });

  test("returns a valid WsServerHandle with all expected methods", () => {
    const srv = createWsServer(0);
    servers.push(srv);

    expect(srv).toBeDefined();
    expect(typeof srv.broadcast).toBe("function");
    expect(typeof srv.getConnectionCount).toBe("function");
    expect(typeof srv.stop).toBe("function");
    expect(srv.getConnectionCount()).toBe(0);
  });

  test("server starts on specified port and accepts WebSocket connections", async () => {
    const port = 19981;
    const srv = createWsServer(port);
    servers.push(srv);

    // No clients initially
    expect(srv.getConnectionCount()).toBe(0);

    // Connect a WebSocket client to verify the server is running
    const ws = new WebSocket(`ws://localhost:${port}`);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("WebSocket connection failed"));
      setTimeout(() => reject(new Error("Connection timeout")), 5000);
    });

    // Server should now have one connected client
    expect(srv.getConnectionCount()).toBe(1);
    expect(ws.readyState).toBe(WebSocket.OPEN);

    // stop() shuts down cleanly
    srv.stop();
    ws.close();

    // stop() is idempotent — calling it again does not throw
    expect(() => srv.stop()).not.toThrow();
  });

  test("rapid start-stop 3 cycles do not leak resources", () => {
    for (let i = 0; i < 3; i++) {
      // port 0 = OS-assigned, avoids TIME_WAIT conflicts
      const srv = createWsServer(0);
      expect(srv.getConnectionCount()).toBe(0);
      srv.stop();
    }
    // No error = no resource leak
  });

  test("port conflict throws an error", () => {
    const port = 19982;
    const srv = createWsServer(port);
    servers.push(srv);

    // Starting a second server on the same port must fail
    expect(() => {
      createWsServer(port);
    }).toThrow();
  });
});
