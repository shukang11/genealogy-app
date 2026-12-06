/**
 * Hono Web Server — app creation + server lifecycle.
 *
 * Assembles routes, middleware, and static file serving,
 * then exports `startServer()` and `app` (for testing).
 */
import type { Server } from "bun";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { join, resolve, sep } from "node:path";
import { Project } from "@genealogy/core";
import { setProjectPath, projectPath } from "./lib/state";
import { registerApiRoutes } from "./routes/api";
import { registerPageRoutes } from "./routes/pages";

const app = new Hono();

// CORS for development
app.use("*", cors());

/**
 * Resolve a URL-decoded relative path against root, rejecting anything that
 * escapes the root (path traversal). Returns null when unsafe.
 */
function safeJoin(root: string, relPath: string): string | null {
  const rootResolved = resolve(root);
  const candidate = resolve(rootResolved, relPath);
  return candidate.startsWith(rootResolved + sep) ? candidate : null;
}

// ─── Static files ─────────────────────────────────────────────────────────

// Serve prototype shared assets as /assets/* (Font Awesome, family-tree JS).
// Prototype static assets live under prototypes/shared/ — /assets/vendor/… resolves to
// prototypes/shared/assets/vendor/… (prototypes/ keeps shared/ out of the preview nav).
const prototypeSharedRoot = join(import.meta.dir, "..", "..", "..", "prototypes", "shared");
app.use("/assets/*", serveStatic({ root: prototypeSharedRoot }));

// Serve shared.css from packages/web/src/assets/ as /assets/shared.css
const webAssetsRoot = join(import.meta.dir, "assets");
app.get("/assets/shared.css", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "shared.css"));
  return new Response(file, {
    headers: { "Content-Type": "text/css; charset=utf-8" },
  });
});

// Serve the single token source (prototypes/shared/tokens.css) as /assets/tokens.css.
// --sa-* variables are declared in exactly one file; the web app only consumes them
// (packages/web/src/assets/shared.css 不再自己声明 token)。
app.get("/assets/tokens.css", async (_c) => {
  const file = Bun.file(join(prototypeSharedRoot, "tokens.css"));
  return new Response(file, {
    headers: { "Content-Type": "text/css; charset=utf-8" },
  });
});

// Serve page scripts from packages/web/src/assets/ as /assets/*.js
app.get("/assets/editor.js", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "editor.js"));
  return new Response(file, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
});

app.get("/assets/telemetry.js", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "telemetry.js"));
  return new Response(file, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
});

app.get("/assets/person-relations.js", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "person-relations.js"));
  return new Response(file, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
});

app.get("/assets/new-person-wizard.js", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "new-person-wizard.js"));
  return new Response(file, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
});

// ─── Project resources (uploaded images) ──────────────────────────────────
app.get("/project-resources/*", async (c) => {
  if (!projectPath) return c.notFound();
  const relPath = c.req.path.slice("/project-resources/".length);
  const filePath = safeJoin(join(projectPath, "resources"), relPath);
  if (!filePath) return c.notFound();
  try {
    const file = Bun.file(filePath);
    // nosniff stops MIME-sniffing uploaded files (e.g. an SVG) as scripts.
    if (await file.exists()) {
      return new Response(file, {
        headers: { "X-Content-Type-Options": "nosniff" },
      });
    }
  } catch {
    // 404
  }
  return c.notFound();
});

// ─── Output files ─────────────────────────────────────────────────────────
app.get("/output/*", async (c) => {
  if (!projectPath) return c.notFound();
  const relPath = c.req.path.slice("/output/".length);
  const filePath = safeJoin(join(projectPath, "output"), relPath);
  if (!filePath) return c.notFound();
  try {
    const file = Bun.file(filePath);
    if (await file.exists()) return new Response(file);
  } catch {
    // 404
  }
  return c.notFound();
});

// ─── Routes ───────────────────────────────────────────────────────────────
registerApiRoutes(app);
registerPageRoutes(app);

// ─── Error handlers ───────────────────────────────────────────────────────
app.notFound((c) => {
  const url = new URL(c.req.url).pathname;
  if (url.startsWith("/api/")) {
    return c.json({ error: `Not found: ${url}` }, 404);
  }
  return c.html(
    `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><title>404 — 样例</title><link rel="stylesheet" href="/assets/tokens.css"><link rel="stylesheet" href="/assets/shared.css"></head>
<body><div class="app"><main class="main" data-state="normal">
<h1>404 — Page Not Found</h1>
<p>The page <code>${url.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</code> does not exist.</p>
<p><a href="/">← Back to Dashboard</a></p>
</main></div></body>
</html>`,
    404,
  );
});

app.onError((err, c) => {
  console.error("[server] error:", err);
  const url = new URL(c.req.url).pathname;
  if (url.startsWith("/api/")) {
    return c.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500,
    );
  }
  const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
  return c.html(
    `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="UTF-8"><title>500 — 样例</title><link rel="stylesheet" href="/assets/tokens.css"><link rel="stylesheet" href="/assets/shared.css"></head>
<body><div class="app"><main class="main" data-state="normal">
<h1>500 — Server Error</h1>
<p>${msg.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
<p><a href="/">← Back to Dashboard</a></p>
</main></div></body>
</html>`,
    500,
  );
});

// ─── Server lifecycle ─────────────────────────────────────────────────────
/**
 * Start the web server. Returns the actual bound port (auto-incremented by up
 * to 10 if the requested port is occupied).
 */
export function startServer(projPath: string, port = 3000): number {
  setProjectPath(projPath);

  // Load for the startup banner only — a broken project still serves so that
  // request-time failures surface through onError as 500s.
  try {
    const project = new Project(projPath);
    project.load();
    const meta = project.getMetadata();
    console.log(`🔍 Genealogy server starting...`);
    console.log(`   Project : ${meta.name}`);
    console.log(
      `   Stats   : ${project.getPersonCount()} persons · ${project.getGenerationCount()} generations · ${project.getRelationshipCount()} relationships`,
    );
  } catch (err) {
    console.warn(
      `⚠ Project load failed (${err instanceof Error ? err.message : err}) — serving anyway.`,
    );
  }

  let server: Server;
  let actualPort = port;
  for (let attempt = 0; ; attempt++) {
    try {
      server = Bun.serve({ fetch: app.fetch, port: actualPort });
      break;
    } catch {
      if (attempt >= 10) {
        throw new Error(`Unable to bind any port from ${port} through ${port + 10}`);
      }
      actualPort = port + attempt + 1;
    }
  }

  // server.port is the actual bound port (OS-assigned when port was 0).
  const boundPort = server!.port;
  console.log(`🚀 Server running at http://localhost:${boundPort}`);
  return boundPort;
}

export { app };
