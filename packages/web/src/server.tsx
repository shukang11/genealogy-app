/**
 * Hono Web Server — API + SSR for genealogy project viewing, editing, and generation.
 *
 * Serves:
 *  - API endpoints  (/api/*)        — JSON data
 *  - Static assets  (/assets/*)     — CSS/JS from templates/assets/
 *  - Output files   (/output/*)     — generated HTML from project output/
 *  - SSR pages      (/, /persons, …) — simple HTML shells
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { readFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Project } from "@genealogy/core";
import { Generator } from "@genealogy/core";
import { HtmlOutputPlugin } from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";
import { renderEditor } from "./pages/editor";
import type { ProjectData } from "@genealogy/core";
import type { Person, Relationship } from "@genealogy/core";

// ─── Module-level state ────────────────────────────────────────────────────

let project: Project | null = null;
let projectData: ProjectData | null = null;
let projectPath = "";

// ─── App ────────────────────────────────────────────────────────────────────

const app = new Hono();

// ─── Middleware ─────────────────────────────────────────────────────────────

// CORS for development
app.use("*", cors());

// ─── Static files: templates/assets/ → /assets/* ───────────────────────────

// Resolve repo-root templates directory relative to this source file
// packages/web/src/server.tsx → ../../../templates
const templatesRoot = join(import.meta.dir, "..", "..", "..", "templates");
app.use("/assets/*", serveStatic({ root: templatesRoot }));

// ─── Serve generated output ─────────────────────────────────────────────────

app.get("/output/*", async (c) => {
  if (!projectPath) return c.notFound();
  const relPath = c.req.path.slice("/output/".length);
  const filePath = join(projectPath, "output", relPath);
  try {
    const file = Bun.file(filePath);
    if (await file.exists()) {
      return new Response(file);
    }
  } catch {
    // fall through to 404
  }
  return c.notFound();
});

// ═════════════════════════════════════════════════════════════════════════════
//  API Routes
// ═════════════════════════════════════════════════════════════════════════════

// ─── GET /api/project — project info (name, description, counts) ────────────

app.get("/api/project", (c) => {
  if (!project) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const meta = project.getMetadata();
  return c.json({
    name: meta.name,
    description: meta.description ?? "",
    version: meta.version ?? "",
    persons: project.getPersonCount(),
    generations: project.getGenerationCount(),
    relationships: project.getRelationshipCount(),
  });
});

// ─── GET /api/generations — generation list with overview ───────────────────

app.get("/api/generations", (c) => {
  if (!project || !projectData) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const generations = projectData.generations.map((gen) => ({
    number: gen.generationNumber,
    name: gen.generationName,
    character: gen.character ?? "",
    personCount: gen.persons.length,
    relationshipCount: gen.relationships.length,
  }));
  return c.json(generations);
});

// ─── GET /api/persons — all persons (optional ?generation=N filter) ─────────

app.get("/api/persons", (c) => {
  if (!project) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const genFilter = c.req.query("generation");
  let persons = project.getAllPersons();

  if (genFilter) {
    const genNum = Number.parseInt(genFilter, 10);
    if (!Number.isNaN(genNum)) {
      persons = persons.filter((p) => {
        const match = p.id.match(/^gen(\d{2})_/);
        return match ? Number.parseInt(match[1], 10) === genNum : false;
      });
    }
  }
  return c.json(persons);
});

// ─── GET /api/persons/:id — person detail + relationships ───────────────────

app.get("/api/persons/:id", (c) => {
  if (!project) {
    return c.json({ error: "No project loaded" }, 500);
  }

  const id = c.req.param("id");
  const allPersons = project.getAllPersons();
  const person = allPersons.find((p) => p.id === id);

  if (!person) {
    return c.json({ error: `Person not found: ${id}` }, 404);
  }

  // Find relationships involving this person
  const allRelationships = project.getAllRelationships();
  const relatedRelationships = allRelationships.filter((rel) => {
    switch (rel.type) {
      case "parent_child":
        return rel.parent === id || rel.child === id;
      case "spouse":
        return rel.person1 === id || rel.person2 === id;
      case "adoption":
        return rel.parent === id || rel.child === id;
      case "adoption_out":
        return (
          rel.biological_parent === id ||
          rel.adoptive_parent === id ||
          rel.adoptive_child === id
        );
      case "sibling":
        return rel.person1 === id || rel.person2 === id;
      default:
        return false;
    }
  });

  return c.json({
    person,
    relationships: relatedRelationships,
  });
});

// ─── GET /api/relationships — all relationships ─────────────────────────────

app.get("/api/relationships", (c) => {
  if (!project) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const relationships = project.getAllRelationships();
  return c.json(relationships);
});

// ─── POST /api/validate — run validator, return results ─────────────────────

app.post("/api/validate", async (c) => {
  if (!project) {
    return c.json({ error: "No project loaded" }, 500);
  }

  // Validation ran during project.load(); if we reach here it passed.
  // Module-level project is guaranteed valid on load, so this is a
  // re-parse to pick up file changes on disk (hot-revalidation).
  try {
    const fresh = new Project(projectPath);
    const data = fresh.load();
    project = fresh;
    projectData = data;
    return c.json({
      valid: true,
      results: [],
      summary: {
        persons: fresh.getPersonCount(),
        generations: fresh.getGenerationCount(),
        relationships: fresh.getRelationshipCount(),
      },
    });
  } catch (err) {
    return c.json({
      valid: false,
      results: [
        {
          level: 1,
          type: "error",
          message: err instanceof Error ? err.message : "Validation failed",
        },
      ],
    });
  }
});

// ─── POST /api/generate — trigger HTML generation ───────────────────────────

app.post("/api/generate", async (c) => {
  if (!projectData) {
    return c.json({ error: "No project loaded" }, 500);
  }

  const outputDir = join(projectPath, "output");
  const generator = new Generator(projectData);
  generator.registerPlugin(new HtmlOutputPlugin(reactRenderer));

  try {
    await generator.generateAll(outputDir);
    return c.json({
      success: true,
      outputDir,
      message: "HTML generated successfully.",
    });
  } catch (err) {
    return c.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      500,
    );
  }
});

// ─── GET /api/editor/list — list generation dirs with TOML file info ─────────

app.get("/api/editor/list", (c) => {
  if (!projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  try {
    const dirs = readdirSync(projectPath, { withFileTypes: true })
      .filter(
        (d) =>
          d.isDirectory() && /^gen\d{2}_.+$/.test(d.name),
      )
      .map((d) => {
        const personsFile = join(projectPath, d.name, "persons.toml");
        const fileExists = existsSync(personsFile);
        return {
          name: d.name,
          path: `${d.name}/persons.toml`,
          exists: fileExists,
        };
      });
    return c.json(dirs);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Failed to list files" },
      500,
    );
  }
});

// ─── GET /api/editor/file?path=gen01_X/persons.toml — read TOML content ──────

app.get("/api/editor/file", (c) => {
  if (!projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const filePath = c.req.query("path");
  if (!filePath) {
    return c.json({ error: "Missing 'path' query parameter" }, 400);
  }
  // Prevent directory traversal
  if (filePath.includes("..")) {
    return c.json({ error: "Invalid path" }, 400);
  }
  const fullPath = join(projectPath, filePath);
  try {
    const content = readFileSync(fullPath, "utf-8");
    return c.json({ path: filePath, content });
  } catch {
    return c.json({ error: `File not found: ${filePath}` }, 404);
  }
});

// ─── POST /api/editor/save — write TOML content back to disk ─────────────────

app.post("/api/editor/save", async (c) => {
  if (!projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  let body: { path?: string; content?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }
  const { path: filePath, content } = body;
  if (!filePath || content === undefined) {
    return c.json(
      { error: "Missing 'path' or 'content' in request body" },
      400,
    );
  }
  if (filePath.includes("..")) {
    return c.json({ error: "Invalid path" }, 400);
  }
  const fullPath = join(projectPath, filePath);
  try {
    writeFileSync(fullPath, content, "utf-8");
    return c.json({ success: true, path: filePath });
  } catch (err) {
    return c.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to save file",
      },
      500,
    );
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  SSR Page Routes (simple HTML shells — React pages enhance these in T15-T17)
// ═════════════════════════════════════════════════════════════════════════════

/** Shared navigation bar rendered on every page. */
function navBar(): string {
  return `
<nav style="
  display:flex; gap:1.5rem; padding:0.75rem 1.5rem;
  background:#1a1a2e; font-family:system-ui,sans-serif;
">
  <a href="/" style="color:#e0e0e0; text-decoration:none; font-weight:600;">Dashboard</a>
  <a href="/family-tree" style="color:#e0e0e0; text-decoration:none;">Family Tree</a>
  <a href="/persons" style="color:#e0e0e0; text-decoration:none;">Persons</a>
  <a href="/editor" style="color:#e0e0e0; text-decoration:none;">Editor</a>
  <a href="/validation" style="color:#e0e0e0; text-decoration:none;">Validation</a>
</nav>`;
}

/** Minimal page skeleton. */
function pageShell(
  title: string,
  content: string,
  extraHead = "",
): string {
  const projectName = project?.getMetadata().name ?? "Genealogy";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} - ${escapeHtml(projectName)}</title>
  <link rel="stylesheet" href="/assets/style.css">
  ${extraHead}
</head>
<body>
  ${navBar()}
  <main style="max-width:960px; margin:2rem auto; padding:0 1.5rem; font-family:system-ui,sans-serif;">
    ${content}
  </main>
  <script src="/assets/main.js"></script>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── / → Dashboard ──────────────────────────────────────────────────────────

app.get("/", (c) => {
  if (!project) {
    return c.html(
      pageShell("Dashboard", "<h1>No project loaded</h1><p>Please start the server with a valid project path.</p>"),
    );
  }
  const meta = project.getMetadata();
  const content = `
<h1>${escapeHtml(meta.name)}</h1>
<p style="color:#666;">${escapeHtml(meta.description ?? "No description")}</p>
<div style="display:flex; gap:1.5rem; margin-top:2rem;">
  <div style="flex:1; background:#f5f5f5; border-radius:8px; padding:1.5rem; text-align:center;">
    <div style="font-size:2.5rem; font-weight:700; color:#1a1a2e;">${project.getPersonCount()}</div>
    <div style="color:#666; margin-top:0.25rem;">Persons</div>
  </div>
  <div style="flex:1; background:#f5f5f5; border-radius:8px; padding:1.5rem; text-align:center;">
    <div style="font-size:2.5rem; font-weight:700; color:#1a1a2e;">${project.getGenerationCount()}</div>
    <div style="color:#666; margin-top:0.25rem;">Generations</div>
  </div>
  <div style="flex:1; background:#f5f5f5; border-radius:8px; padding:1.5rem; text-align:center;">
    <div style="font-size:2.5rem; font-weight:700; color:#1a1a2e;">${project.getRelationshipCount()}</div>
    <div style="color:#666; margin-top:0.25rem;">Relationships</div>
  </div>
</div>
`;
  return c.html(pageShell("Dashboard", content));
});

// ─── /family-tree → Family tree visualization ───────────────────────────────

app.get("/family-tree", (c) => {
  const content = `
<h1>Family Tree</h1>
<p style="color:#666;">Interactive family tree visualization coming soon.</p>
<div id="family-tree-root" style="margin-top:2rem; min-height:400px; border:1px dashed #ccc; border-radius:8px; display:flex; align-items:center; justify-content:center; color:#999;">
  Tree visualization placeholder
</div>
`;
  return c.html(pageShell("Family Tree", content));
});

// ─── /persons → Person list ─────────────────────────────────────────────────

app.get("/persons", (c) => {
  if (!project) {
    return c.html(
      pageShell("Persons", "<h1>No project loaded</h1>"),
    );
  }
  const persons = project.getAllPersons();
  const rows = persons
    .map(
      (p) => `
<tr>
  <td><a href="/api/persons/${escapeHtml(p.id)}" style="color:#1a1a2e;">${escapeHtml(p.name)}</a></td>
  <td>${escapeHtml(p.gender ?? "—")}</td>
  <td>${p.birth_year ?? "—"}</td>
  <td>${p.death_year ?? "—"}</td>
</tr>`,
    )
    .join("\n");

  const content = `
<h1>Persons</h1>
<p style="color:#666;">${persons.length} persons found</p>
<table style="width:100%; border-collapse:collapse; margin-top:1rem;">
  <thead>
    <tr style="background:#1a1a2e; color:#fff;">
      <th style="padding:0.75rem; text-align:left;">Name</th>
      <th style="padding:0.75rem; text-align:left;">Gender</th>
      <th style="padding:0.75rem; text-align:left;">Birth Year</th>
      <th style="padding:0.75rem; text-align:left;">Death Year</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
  </tbody>
</table>
`;
  return c.html(pageShell("Persons", content));
});

// ─── /editor → TOML editor (CodeMirror 6) ───────────────────────────────────

app.get("/editor", (_c) => {
  return _c.html(renderEditor());
});

// ─── /validation → Validation report ────────────────────────────────────────

app.get("/validation", (c) => {
  if (!project) {
    return c.html(
      pageShell("Validation", "<h1>No project loaded</h1>"),
    );
  }
  const content = `
<h1>Validation Report</h1>
<p style="color:#2e7d32; font-weight:600;">✓ Project loaded and validated successfully.</p>
<ul style="margin-top:1rem; line-height:1.8;">
  <li><strong>Persons:</strong> ${project.getPersonCount()}</li>
  <li><strong>Generations:</strong> ${project.getGenerationCount()}</li>
  <li><strong>Relationships:</strong> ${project.getRelationshipCount()}</li>
</ul>
<p style="color:#666; margin-top:1.5rem;">Detailed validation report with per-level checks coming soon.</p>
`;
  return c.html(pageShell("Validation", content));
});

// ═════════════════════════════════════════════════════════════════════════════
//  Error handlers
// ═════════════════════════════════════════════════════════════════════════════

// 404 — unknown API routes return JSON, pages return HTML
app.notFound((c) => {
  const url = new URL(c.req.url).pathname;
  if (url.startsWith("/api/")) {
    return c.json({ error: `Not found: ${url}` }, 404);
  }
  return c.html(
    pageShell(
      "404 - Not Found",
      `<h1>404 — Page Not Found</h1><p>The page <code>${escapeHtml(url)}</code> does not exist.</p><p><a href="/">← Back to Dashboard</a></p>`,
    ),
    404,
  );
});

// 500 — global error handler
app.onError((err, c) => {
  console.error("[server] error:", err);
  const url = new URL(c.req.url).pathname;
  if (url.startsWith("/api/")) {
    return c.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500,
    );
  }
  return c.html(
    pageShell(
      "500 - Server Error",
      `<h1>500 — Server Error</h1><p>${escapeHtml(err instanceof Error ? err.message : "An unexpected error occurred.")}</p><p><a href="/">← Back to Dashboard</a></p>`,
    ),
    500,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  Server lifecycle
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Start the Hono web server on the given project path.
 *
 * Loads project data once at startup (shared across all routes),
 * then listens on the specified port (default 3000).
 *
 * @param projPath - Path to the genealogy project directory (contains genealogy.yaml)
 * @param port     - TCP port (default 3000)
 */
export function startServer(projPath: string, port = 3000): void {
  projectPath = projPath;
  project = new Project(projectPath);
  projectData = project.load();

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

// Export app for testing / programmatic use
export { app };
