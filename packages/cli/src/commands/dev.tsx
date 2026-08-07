/**
 * dev command - Live Editing development mode
 *
 * Starts:
 *   1. WebSocket server on port 3001 for hot-reload broadcasting
 *   2. Hono web server on port 3000 serving the project output/
 *   3. chokidar file watcher on '**'/persons.toml' glob (300ms debounce + queue)
 *
 * On file change: validate, generate, broadcast reload via WebSocket.
 * Ink status panel shows project name, watched file count, last validation
 * result, and active WebSocket connections.
 * Press Ctrl+C to stop.
 */

import React, { useEffect, useState, useRef } from "react";
import { Text, Box, useApp } from "ink";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { watch } from "chokidar";
import { Project } from "@genealogy/core";
import { Generator } from "@genealogy/core";
import { HtmlOutputPlugin } from "@genealogy/core";
import { startServer } from "@genealogy/web";
import { createWsServer } from "@genealogy/web";
import type { WsServerHandle } from "@genealogy/web";
import { reactRenderer } from "@genealogy/renderer";

// ── Constants ──────────────────────────────────────────────────────────────

const WS_PORT = 3001;
const WEB_PORT = 3000;

// Build WS client script as concatenated strings to avoid TSX parser
// treating <script> / </script> inside template literals as JSX tags.
const WS_SCRIPT_OPEN = "<scr" + "ipt>";
const WS_SCRIPT_CLOSE = "</scr" + "ipt>";

/** Client auto-reload script targeting the given WebSocket port. */
function wsClientScript(port: number): string {
  return (
    WS_SCRIPT_OPEN +
    "\n  const ws = new WebSocket('ws://localhost:" +
    port +
    "');" +
    "\n  ws.onmessage = (e) => { if (JSON.parse(e.data).event === 'reload') location.reload(); };" +
    "\n" +
    WS_SCRIPT_CLOSE
  );
}

// ── Component ──────────────────────────────────────────────────────────────

interface DevProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Dev: React.FC<DevProps> = ({ projectPath }) => {
  const { exit } = useApp();
  const [phase, setPhase] = useState<"starting" | "running" | "error">("starting");
  const [projectName, setProjectName] = useState("");
  const [watchedFileCount, setWatchedFileCount] = useState(0);
  const [wsConnectionCount, setWsConnectionCount] = useState(0);
  const [lastValidateResult, setLastValidateResult] = useState<"✔ OK" | "✘ FAIL" | "…">("…");
  const [lastEvent, setLastEvent] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Refs for cross-render access (debounce timer, promise queue, mounted flag)
  const mountedRef = useRef(true);
  const wsRef = useRef<WsServerHandle | null>(null);
  // Actual WS port — set from the real web port so a web-port shift doesn't
  // collide with the fixed 3001 default.
  const wsPortRef = useRef(WS_PORT);
  const watcherRef = useRef<ReturnType<typeof watch> | null>(null);
  const pendingRef = useRef<Promise<void> | null>(null);
  const queuedRef = useRef(false);

  // ── Helpers ────────────────────────────────────────────────────────────

  /** Inject the WebSocket auto-reload <script> tag into generated index.html. */
  function injectWsScript(): void {
    const htmlPath = join(projectPath, "output", "index.html");
    let html: string;
    try {
      html = readFileSync(htmlPath, "utf-8");
    } catch {
      return; // file doesn't exist yet
    }
    if (html.includes("ws://localhost:")) return; // already injected
    const bodyClose = "</bod" + "y>";
    html = html.replace(bodyClose, wsClientScript(wsPortRef.current) + "\n" + bodyClose);
    writeFileSync(htmlPath, html, "utf-8");
  }

  /** Single validate → generate → broadcast cycle.  Must not run concurrently. */
  async function runCycle(): Promise<void> {
    if (!mountedRef.current) return;

    // 1. Load (validate) project from disk — throws on validation failure
    const project = new Project(projectPath);
    const data = project.load();

    // 2. Generate HTML
    const outputDir = join(projectPath, "output");
    const generator = new Generator(data);
    generator.registerPlugin(new HtmlOutputPlugin(reactRenderer));
    await generator.generateAll(outputDir);

    // 3. Inject WS client script so browsers auto-reload
    injectWsScript();

    // 4. Keep the Hono server's module-level state in sync
    //    so API routes (/api/validate, /api/generate, etc.) see fresh data.
    try {
      await fetch(`http://localhost:${WEB_PORT}/api/validate`, { method: "POST" });
    } catch {
      // Non-critical — the generated HTML is already fresh on disk
    }

    // 5. Broadcast "reload" to all connected browser clients
    wsRef.current?.broadcast({ event: "reload" });

    if (mountedRef.current) {
      setLastValidateResult("✔ OK");
      setLastEvent(new Date().toLocaleTimeString());
    }
  }

  /** Debounced + queued entry point for file-change events. */
  function scheduleRebuild(): void {
    if (!mountedRef.current) return;

    // If a cycle is already running, mark one as queued (last-write-wins)
    if (pendingRef.current) {
      queuedRef.current = true;
      return;
    }

    pendingRef.current = runCycle()
      .then(() => {
        pendingRef.current = null;
        if (queuedRef.current && mountedRef.current) {
          queuedRef.current = false;
          scheduleRebuild(); // drain the queued rebuild
        }
      })
      .catch((err: unknown) => {
        if (mountedRef.current) {
          setLastValidateResult("✘ FAIL");
          setLastEvent(err instanceof Error ? err.message : String(err));
        }
        pendingRef.current = null;
        queuedRef.current = false;
      });
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────

  useEffect(() => {
    mountedRef.current = true;

    try {
      // 1. Validate project existence
      const project = new Project(projectPath);
      if (!project.exists()) {
        setErrorMsg(
          `Project does not exist at: ${projectPath}. No genealogy.yaml found.`,
        );
        setPhase("error");
        return;
      }

      // 2. Load project (parse + validate) and stash metadata
      const data = project.load();
      setProjectName(data.genealogyConfig.project.name);

      // 3. Initial HTML generation + WS script injection
      const outputDir = join(projectPath, "output");
      const generator = new Generator(data);
      generator.registerPlugin(new HtmlOutputPlugin(reactRenderer));
      generator.generateAll(outputDir).then(() => {
        injectWsScript();
      });

      // 4. Start the Hono web server (also loads project for its API routes).
      //    startServer may auto-increment the port if WEB_PORT is busy.
      const actualWebPort = startServer(projectPath, WEB_PORT);

      // 5. Start the WebSocket server for hot-reload broadcasting on web+1,
      //    so a web-port shift doesn't collide with the fixed 3001 default.
      wsPortRef.current = actualWebPort + 1;
      const ws = createWsServer(wsPortRef.current);
      wsRef.current = ws;

      // 6. File watcher — chokidar on **/persons.toml
      const watcher = watch("**/persons.toml", {
        cwd: projectPath,
        ignored: /(^|[\/\\])\../, // ignore dotfiles / node_modules
        persistent: true,
        ignoreInitial: true, // don't fire events for already-existing files
      });
      watcherRef.current = watcher;

      watcher.on("ready", () => {
        if (!mountedRef.current) return;
        const watched = watcher.getWatched();
        let count = 0;
        for (const files of Object.values(watched)) {
          count += files.length;
        }
        setWatchedFileCount(count);
      });

      // Debounced handler — 300 ms after last event before triggering rebuild
      let debounceTimer: ReturnType<typeof setTimeout>;
      const onFileEvent = (): void => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(scheduleRebuild, 300);
      };

      watcher.on("add", onFileEvent);
      watcher.on("change", onFileEvent);
      watcher.on("unlink", onFileEvent);

      // 7. Poll WS connection count every second for the status panel
      const interval = setInterval(() => {
        if (!mountedRef.current) return;
        setWsConnectionCount(ws.getConnectionCount());
      }, 1000);

      setLastValidateResult("✔ OK");
      setLastEvent(new Date().toLocaleTimeString());
      setPhase("running");

      // Cleanup on unmount (Ctrl+C or error)
      return () => {
        mountedRef.current = false;
        clearInterval(interval);
        void watcher.close();
        ws.stop();
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  }, []);

  // Exit the Ink app on unrecoverable error
  useEffect(() => {
    if (phase === "error") {
      const timer = setTimeout(() => exit(), 0);
      return () => clearTimeout(timer);
    }
  }, [phase, exit]);

  // ── Render ──────────────────────────────────────────────────────────────

  if (phase === "starting") {
    return <Text>Starting dev server…</Text>;
  }

  if (phase === "error") {
    return (
      <Box>
        <Text color="red">✘ Error: </Text>
        <Text>{errorMsg}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Box>
        <Text color="green">✔ Dev server running </Text>
        <Text dimColor>Press Ctrl+C to stop</Text>
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Box>
          <Text>Project: </Text>
          <Text bold>{projectName}</Text>
        </Box>
        <Box>
          <Text>Watching: </Text>
          <Text>
            {watchedFileCount} file{watchedFileCount !== 1 ? "s" : ""}
          </Text>
        </Box>
        <Box>
          <Text>Validate: </Text>
          <Text
            color={
              lastValidateResult === "✔ OK"
                ? "green"
                : lastValidateResult === "…"
                  ? undefined
                  : "red"
            }
          >
            {lastValidateResult}
          </Text>
          {lastEvent ? (
            <Text dimColor> ({lastEvent})</Text>
          ) : null}
        </Box>
        <Box>
          <Text>WS connections: </Text>
          <Text>{wsConnectionCount}</Text>
        </Box>
      </Box>
    </Box>
  );
};

export default Dev;
