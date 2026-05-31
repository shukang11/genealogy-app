/**
 * WebSocket server for hot-reload broadcasting in dev mode.
 *
 * Uses Bun's built-in WebSocket support — no external WS library needed.
 * Maintains a set of connected clients and exposes broadcast / status methods.
 */

import type { ServerWebSocket } from "bun";

export interface WsServerHandle {
  /** Broadcast a JSON-serializable message to all connected clients. */
  broadcast: (data: Record<string, unknown>) => void;
  /** Return the number of currently connected WebSocket clients. */
  getConnectionCount: () => number;
  /** Stop the WebSocket server, closing all connections. */
  stop: () => void;
}

/**
 * Create a WebSocket server on the given port.
 *
 * Only accepts WebSocket upgrade requests; regular HTTP requests receive
 * a plain-text status response.
 */
export function createWsServer(port: number): WsServerHandle {
  const clients = new Set<ServerWebSocket<unknown>>();

  function broadcast(data: Record<string, unknown>): void {
    const msg = JSON.stringify(data);
    const dead: ServerWebSocket<unknown>[] = [];
    for (const ws of clients) {
      try {
        ws.send(msg);
      } catch {
        dead.push(ws);
      }
    }
    for (const ws of dead) clients.delete(ws);
  }

  const server = Bun.serve({
    port,
    fetch(req, srv) {
      if (srv.upgrade(req)) return; // upgraded — no Response returned
      return new Response("genealogy dev — WebSocket server", { status: 200 });
    },
    websocket: {
      open(ws) {
        clients.add(ws);
      },
      close(ws) {
        clients.delete(ws);
      },
      message() {
        // No-op — server only broadcasts, doesn't receive
      },
    },
  });

  return {
    broadcast,
    getConnectionCount: () => clients.size,
    stop: () => server.stop(),
  };
}
