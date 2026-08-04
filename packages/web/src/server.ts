/**
 * Hono Web Server — app creation + server lifecycle.
 *
 * Assembles routes, middleware, and static file serving,
 * then exports `startServer()` and `app` (for testing).
 */
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { join } from "node:path";
import { Project } from "@genealogy/core";
import { setProject } from "./lib/state";
import { registerApiRoutes } from "./routes/api";
import { registerPageRoutes } from "./routes/pages";

const app = new Hono();

// CORS for development
app.use("*", cors());

// ─── Static files ─────────────────────────────────────────────────────────

// Serve prototypes/ as /assets/* (Font Awesome, family-tree JS under assets/)
const prototypesRoot = join(import.meta.dir, "..", "..", "..", "prototypes");
app.use("/assets/*", serveStatic({ root: prototypesRoot }));

// Serve shared.css from packages/web/src/assets/ as /assets/shared.css
const webAssetsRoot = join(import.meta.dir, "assets");
app.get("/assets/shared.css", async (_c) => {
  const file = Bun.file(join(webAssetsRoot, "shared.css"));
  return new Response(file, {
    headers: { "Content-Type": "text/css; charset=utf-8" },
  });
});

// ─── Output files ─────────────────────────────────────────────────────────
app.get("/output/*", async (c) => {
  const state = await import("./lib/state");
  if (!state.projectPath) return c.notFound();
  const relPath = c.req.path.slice("/output/".length);
  const filePath = join(state.projectPath, "output", relPath);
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
<head><meta charset="UTF-8"><title>404 — 样例</title><link rel="stylesheet" href="/assets/shared.css"></head>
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
<head><meta charset="UTF-8"><title>500 — 样例</title><link rel="stylesheet" href="/assets/shared.css"></head>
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
export function startServer(projPath: string, port = 3000): void {
  const project = new Project(projPath);
  const data = project.load();
  setProject(project, data, projPath);

  const meta = project.getMetadata();
  console.log(`🔍 Genealogy server starting...`);
  console.log(`   Project : ${meta.name}`);
  console.log(
    `   Stats   : ${project.getPersonCount()} persons · ${project.getGenerationCount()} generations · ${project.getRelationshipCount()} relationships`,
  );

  Bun.serve({
    fetch: app.fetch,
    port,
  });

  console.log(`🚀 Server running at http://localhost:${port}`);
}

export { app };
