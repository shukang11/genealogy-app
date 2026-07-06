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
import { renderSidebar, getActivePageForRoute } from "./assets/sidebar";
import { renderPersonDetail } from "./pages/person-detail";
import type { PersonDetailData } from "./pages/person-detail";

import { renderGenerationMgr } from "./pages/generation-mgr";
import { renderGenerateOutput } from "./pages/generate-output";
import { renderSettings } from "./pages/settings";
import { renderInitPage } from "./pages/init";
// ─── Module-level state ────────────────────────────────────────────────────

let project: Project | null = null;
let projectData: ProjectData | null = null;
let projectPath = "";

// ─── App ────────────────────────────────────────────────────────────────────

const app = new Hono();

// ─── Middleware ─────────────────────────────────────────────────────────────

// CORS for development
app.use("*", cors());

// ─── Static files ──────────────────────────────────────────────────────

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

// ─── PUT /api/project — update project metadata ────────────────────────────

app.put("/api/project", async (c) => {
  if (!project || !projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  try {
    const body = await c.req.json();
    const { name, description } = body;
    if (!name || typeof name !== "string") {
      return c.json({ error: "Project name is required" }, 400);
    }
    // Read current genealogy.yaml, update it, write back
    const yamlPath = join(projectPath, "genealogy.yaml");
    let yaml = readFileSync(yamlPath, "utf-8");
    // Simple YAML field update (line-based)
    const lines = yaml.split("\n");
    const newLines = lines.map((line) => {
      if (line.trimStart().startsWith("name:") && line.trimStart() !== "name:") {
        return line.replace(/name:.*/, `  name: "${name.replace(/"/g, '\\"')}"`);
      }
      if (description !== undefined && line.trimStart().startsWith("description:")) {
        return description
          ? line.replace(/description:.*/, `  description: "${description.replace(/"/g, '\\"')}"`)
          : `  # description: ""`;
      }
      return line;
    });
    writeFileSync(yamlPath, newLines.join("\n"), "utf-8");
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Failed to update project" }, 500);
  }
});

// ─── DELETE /api/project — delete entire project directory ──────────────────

app.delete("/api/project", async (c) => {
  if (!project || !projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  const confirmHeader = c.req.header("X-Confirm-Delete");
  if (confirmHeader !== "true") {
    return c.json({ error: "Confirmation header required" }, 400);
  }
  try {
    const { rmSync } = await import("node:fs");
    rmSync(projectPath, { recursive: true, force: true });
    project = null;
    projectData = null;
    projectPath = "";
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Failed to delete project" }, 500);
  }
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

// ─── GET /api/generations/detail — generation list with per-generation counts ──

app.get("/api/generations/detail", (c) => {
  if (!project) return c.json({ error: "No project loaded" }, 500);
  const generations = project.getGenerations();
  const details = generations.map((g) => ({
    number: g.number,
    dirName: g.dirName,
    generationName: g.generationName,
    character: g.character ?? "",
    personCount: g.persons.length,
    relationshipCount: g.relationships.length,
  }));
  return c.json(details);
});

// ─── DELETE /api/generations/:number — delete a generation directory ──────────

app.delete("/api/generations/:number", async (c) => {
  if (!project) return c.json({ error: "No project loaded" }, 500);
  const numStr = c.req.param("number");
  const num = parseInt(numStr, 10);
  if (isNaN(num)) return c.json({ error: "Invalid generation number" }, 400);
  
  const generations = project.getGenerations();
  const genData = generations.find((g) => g.number === num);
  if (!genData) return c.json({ error: `Generation ${num} not found` }, 404);
  if (genData.persons.length > 0) {
    return c.json({ error: "Generation has persons and cannot be deleted" }, 400);
  }
  
  const deleted = project.deleteGeneration(num);
  if (!deleted) return c.json({ error: "Failed to delete generation" }, 500);
  return c.json({ success: true });
});

// ─── POST /api/generations — add a new generation ──────────────────────────

app.post("/api/generations", async (c) => {
  if (!project) return c.json({ error: "No project loaded" }, 500);
  try {
    const body = await c.req.json();
    const num = parseInt(body.number, 10);
    if (isNaN(num)) return c.json({ error: "Invalid number" }, 400);
    const name = body.name || `第${num}世`;
    const character = body.character || "";
    const added = project.addTomlGeneration(num, name, character);
    if (!added) return c.json({ error: "Generation already exists or could not be created" }, 400);
    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Invalid request" }, 400);
  }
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

// ─── POST /api/project/init — create a new project ──────────────────────────

app.post("/api/project/init", async (c) => {
  if (project) {
    return c.json({ error: "Project already loaded" }, 400);
  }
  try {
    const body = await c.req.json();
    const { name, description } = body;
    if (!name || typeof name !== "string") {
      return c.json({ error: "Project name is required" }, 400);
    }
    // Create project in a projects/ subdirectory
    const projectsDir = c.req.query("dir") || join(process.cwd(), "projects");
    const projectDir = join(projectsDir, name.replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_"));
    const newProject = new Project(projectDir);
    const created = newProject.createProject(name, description || "");
    if (!created) {
      return c.json({ error: "Project directory already exists or could not be created" }, 400);
    }
    // Load the new project into state
    projectPath = projectDir;
    project = newProject;
    projectData = project.load();
    return c.json({ success: true, path: projectDir });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Failed to create project" }, 500);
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
  const path = c.req.query("path");
  if (!path) {
    return c.json({ error: "Missing path query parameter" }, 400);
  }
  const filePath = join(projectPath, path);
  if (!existsSync(filePath)) {
    return c.json({ error: "File not found" }, 404);
  }
  try {
    const content = readFileSync(filePath, "utf-8");
    return c.json({ content });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Failed to read file" },
      500,
    );
  }
});

// ─── POST /api/editor/save — write TOML content back to disk ─────────────────

app.post("/api/editor/save", async (c) => {
  if (!projectPath) {
    return c.json({ error: "No project loaded" }, 500);
  }
  try {
    const body = await c.req.json();
    const { path, content } = body;
    if (!path || content === undefined) {
      return c.json({ error: "Missing path or content" }, 400);
    }
    const filePath = join(projectPath, path);
    writeFileSync(filePath, content, "utf-8");
    return c.json({ success: true });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Failed to save file" },
      500,
    );
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  SSR Page Routes
// ═════════════════════════════════════════════════════════════════════════════

// ─── / → Dashboard ──────────────────────────────────────────────────────────

app.get("/", (c) => {
  if (!project) {
    return c.redirect("/init");
  }
  const meta = project.getMetadata();
  const persons = project.getPersonCount();
  const generations = project.getGenerationCount();
  const relationships = project.getRelationshipCount();
  const genList = project.getGenerations();

  // Generation bar
  let genBarHtml = "";
  if (genList.length > 0) {
    const genBlocks = genList.map((g) => {
      const genName = g.generationName || `第${g.number}世`;
      return `<span class="gen-block">${escapeHtml(genName)}</span>`;
    });
    genBarHtml = '<div class="gen-bar" style="display: flex; align-items: center; gap: var(--space-2xs); flex-wrap: wrap; margin-bottom: var(--space-md);">' +
      genBlocks.join('<span class="gen-arrow">→</span>') +
      '</div>';
  }

  const content = `
<div class="page-header">
  <h1>${escapeHtml(meta.name)}</h1>
</div>
<p class="section-desc">${escapeHtml(meta.description ?? "暂无描述")}</p>

<div class="stats-grid">
  <div class="stat-card">
    <div class="stat-icon"><i class="fa-regular fa-user"></i></div>
    <div class="stat-number">${persons}</div>
    <div class="stat-label">族人总数</div>
  </div>
  <div class="stat-card">
    <div class="stat-icon"><i class="fa-regular fa-layer-group"></i></div>
    <div class="stat-number">${generations}</div>
    <div class="stat-label">世代</div>
  </div>
  <div class="stat-card">
    <div class="stat-icon"><i class="fa-regular fa-link"></i></div>
    <div class="stat-number">${relationships}</div>
    <div class="stat-label">关系</div>
  </div>
</div>

${genBarHtml}

<h2>快捷操作</h2>
<div class="actions-grid">
  <a href="/editor" class="action-card">
    <i class="fa-regular fa-user-plus"></i>
    新增族人
  </a>
  <a href="/validation" class="action-card">
    <i class="fa-regular fa-circle-check"></i>
    运行校验
  </a>
  <a href="/generate" class="action-card">
    <i class="fa-regular fa-file-export"></i>
    生成输出
  </a>
  <a href="/generations" class="action-card">
    <i class="fa-regular fa-layer-group"></i>
    世代管理
  </a>
</div>
`;
  return c.html(pageShell("总览", content, { currentPage: "dashboard" }));
});
// ─── /family-tree → Family tree visualization ───────────────────────────────

app.get("/family-tree", (c) => {
  if (!project) {
    return c.html(
      pageShell("世系图", '<div class="empty-state"><i class="fa-regular fa-sitemap"></i><p>请加载项目后查看</p></div>', { currentPage: "family-tree" }),
    );
  }
  const content = `
<div class="page-header">
  <h1>世系图</h1>
  <span style="color: var(--text-muted); font-size: var(--text-sm);">${project.getPersonCount()} 位族人 · ${project.getGenerationCount()} 个世代</span>
</div>
<div class="card" style="padding: 0; overflow: hidden; min-height: 500px;">
  <div id="family-tree-container" style="width: 100%; min-height: 500px; position: relative;">
    <div class="loading-state" id="tree-loading" style="position: absolute; inset: 0; display: flex;">
      <div class="spinner"></div>
      <p>加载世系数据…</p>
    </div>
  </div>
</div>
<script src="https://d3js.org/d3.v7.min.js"></script>
<script>
async function loadFamilyTree() {
  const container = document.getElementById('family-tree-container');
  const loading = document.getElementById('tree-loading');
  
  try {
    const [personsRes, relsRes] = await Promise.all([
      fetch('/api/persons'),
      fetch('/api/relationships'),
    ]);
    const persons = await personsRes.json();
    const relationships = await relsRes.json();
    
    loading.style.display = 'none';
    
    if (persons.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding: var(--space-2xl);"><i class="fa-regular fa-users"></i><p>暂无族人数据</p></div>';
      return;
    }
    
    // Build a simple tree using D3
    const width = container.clientWidth || 800;
    const height = Math.max(500, persons.length * 40);
    
    const svg = d3.select('#family-tree-container')
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .style('background', 'var(--surface)');
    
    const g = svg.append('g')
      .attr('transform', 'translate(40, 40)');
    
    // Build person lookup
    const personMap = {};
    persons.forEach(function(p) { personMap[p.id] = p; });
    
    // Build parent-child edges
    const links = [];
    const nodeSet = new Set();
    relationships.forEach(function(rel) {
      if (rel.type === 'parent_child' && rel.parent && rel.child) {
        links.push({ source: rel.child, target: rel.parent });
        nodeSet.add(rel.parent);
        nodeSet.add(rel.child);
      }
    });
    
    const nodes = Array.from(nodeSet).map(function(id) { 
      return { id: id, name: (personMap[id] || {}).name || id };
    });
    
    if (links.length === 0) {
      // Simple list view
      persons.forEach(function(p, i) {
        g.append('text')
          .attr('x', 0)
          .attr('y', i * 30 + 20)
          .attr('font-family', 'var(--font)')
          .attr('font-size', '14px')
          .attr('fill', 'var(--text)')
          .text(p.name + (p.courtesy_name ? ' (' + p.courtesy_name + ')' : '') + ' — ' + (p.gender === 'male' ? '♂' : p.gender === 'female' ? '♀' : ''));
      });
      return;
    }
    
    // Create a tree layout
    const stratify = d3.stratify()
      .id(function(d) { return d.id; })
      .parentId(function(d) {
        const link = links.find(function(l) { return l.source === d.id; });
        return link ? link.target : null;
      });
    
    const root = stratify(nodes)
      .sort(function(a, b) { return (a.data.name || '').localeCompare(b.data.name || ''); });
    
    const treeLayout = d3.tree().size([width - 80, height - 80]);
    treeLayout(root);
    
    // Draw links
    g.selectAll('.link')
      .data(root.links())
      .enter().append('path')
      .attr('class', 'link')
      .attr('fill', 'none')
      .attr('stroke', 'var(--border-mid)')
      .attr('stroke-width', 1.5)
      .attr('d', d3.linkHorizontal()
        .x(function(d) { return d.y; })
        .y(function(d) { return d.x; })
      );
    
    // Draw nodes
    const node = g.selectAll('.node')
      .data(root.descendants())
      .enter().append('g')
      .attr('class', 'node')
      .attr('transform', function(d) { return 'translate(' + d.y + ',' + d.x + ')'; });
    
    node.append('circle')
      .attr('r', 5)
      .attr('fill', 'var(--accent)')
      .attr('stroke', 'var(--surface)')
      .attr('stroke-width', 2);
    
    node.append('text')
      .attr('dx', 10)
      .attr('dy', 4)
      .attr('font-family', 'var(--font)')
      .attr('font-size', '13px')
      .attr('fill', 'var(--text)')
      .text(function(d) { return d.data.name; });
    
    // Set SVG height to fit
    const maxY = d3.max(root.descendants(), function(d) { return d.x; }) || height;
    svg.attr('height', maxY + 80);
    
  } catch (err) {
    loading.style.display = 'none';
    container.innerHTML = '<div class="error-banner" style="margin: var(--space-md);"><i class="fa-regular fa-circle-exclamation"></i> 加载失败: ' + err.message + '</div>';
  }
}

loadFamilyTree();
</script>
`;
  return c.html(pageShell("世系图", content, { currentPage: "family-tree" }));
});

/** Minimal page skeleton using shared sidebar layout. */
function pageShell(
  title: string,
  content: string,
  options: { extraHead?: string; currentPage?: string; activePage?: string } = {},
): string {
  const projectName = project?.getMetadata().name ?? "Genealogy";
  const titleSuffix = projectName === "Genealogy" ? "样例" : `${projectName} — 样例`;
  const currentPage = options.currentPage ?? "";
  const activePage = options.activePage ?? "";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} — ${titleSuffix}</title>
  <link rel="stylesheet" href="/assets/shared.css">
  <link rel="stylesheet" href="/assets/vendor/fontawesome/css/all.min.css">
  ${options.extraHead ?? ""}
  <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📜</text></svg>">
</head>
<body>
  <div class="app">
    ${renderSidebar(currentPage, activePage)}
    <main class="main" data-state="normal">
      ${content}
    </main>
  </div>
  <script>
    // Mobile sidebar toggle
    document.addEventListener('click', function(e) {
      var sidebar = document.querySelector('.sidebar');
      var toggle = e.target.closest('.menu-toggle');
      if (toggle) {
        sidebar.style.display = 'flex';
        return;
      }
      if (sidebar && sidebar.style.display === 'flex' && !sidebar.contains(e.target) && !e.target.closest('.menu-toggle')) {
        sidebar.style.display = '';
      }
    });
  </script>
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



// ─── /persons → Person list ─────────────────────────────────────────────────

app.get("/persons", (c) => {
  if (!project) {
    return c.html(
      pageShell("族人", '<div class="empty-state"><i class="fa-regular fa-users"></i><p>请加载项目后查看</p></div>', { currentPage: "persons" }),
    );
  }
  const persons = project.getAllPersons();
  const generations = project.getGenerations();
  
  // Pre-render table rows for all persons (client-side JS handles filter/pagination)
  const allRowsHtml = persons.map((p) => {
    const genId = p.id?.match(/^gen(\d{2})_/)?.[1] ?? "";
    const nameDisplay = escapeHtml(p.name) + (p.courtesy_name ? "（" + escapeHtml(p.courtesy_name) + "）" : "");
    const genderIcon = p.gender === "男" || p.gender === "male"
      ? '<i class="fa-regular fa-mars" style="color: #4a90d9;"></i>'
      : p.gender === "女" || p.gender === "female"
        ? '<i class="fa-regular fa-venus" style="color: #d94a7a;"></i>'
        : "—";
    const lifeYears = [p.birth_year, p.death_year].filter(y => y != null).join(" — ");
    return `<tr data-name="${escapeHtml(p.name).toLowerCase()}" data-gen="${genId}">
  <td><a href="/person/${escapeHtml(p.id)}" style="font-weight: 500; color: var(--accent); text-decoration: none;">${nameDisplay}</a></td>
  <td>${genderIcon}</td>
  <td>${lifeYears || "—"}</td>
  <td class="col-actions"><a href="/person/${escapeHtml(p.id)}" class="btn btn-sm btn-ghost">详情</a></td>
</tr>`;
  }).join("\n");

  const genOptions = generations.map((g) => {
    const num = g.number ?? "";
    const label = g.generationName || `第${num}世`;
    return `<option value="gen${String(num).padStart(2, "0")}">${escapeHtml(label)}</option>`;
  }).join("\n");

  const content = `
<div class="page-header">
  <h1>族人</h1>
  <span style="color: var(--text-muted); font-size: var(--text-sm);" id="total-count">共 ${persons.length} 人</span>
</div>

<div class="filter-bar">
  <div class="field" style="margin-bottom: 0; flex: 1; min-width: 160px;">
    <input type="text" id="search-input" placeholder="搜索姓名…" style="font-family: var(--font);">
  </div>
  <select id="gen-filter" class="field" style="margin-bottom: 0; flex: 0 0 auto; min-width: 120px;">
    <option value="">所有世代</option>
    ${genOptions}
  </select>
</div>

<div class="table-wrap">
  <table class="data-table" id="persons-table">
    <thead>
      <tr>
        <th>姓名</th>
        <th>性别</th>
        <th>生卒年</th>
        <th class="col-actions"></th>
      </tr>
    </thead>
    <tbody id="persons-tbody">
      ${allRowsHtml}
    </tbody>
  </table>
</div>

<div class="pagination" id="pagination">
  <button class="btn btn-sm" id="prev-page" onclick="changePage(-1)" disabled>
    <i class="fa-regular fa-chevron-left"></i> 上一页
  </button>
  <span class="page-info" id="page-info">1 / 1</span>
  <button class="btn btn-sm" id="next-page" onclick="changePage(1)" disabled>
    下一页 <i class="fa-regular fa-chevron-right"></i>
  </button>
</div>

<script>
  const PAGE_SIZE = 8;
  let currentPage = 0;
  let allRows = Array.from(document.querySelectorAll('#persons-tbody tr'));

  function getFilteredRows() {
    const query = document.getElementById('search-input').value.toLowerCase().trim();
    const genFilter = document.getElementById('gen-filter').value;
    return allRows.filter(function(row) {
      const nameMatch = !query || row.getAttribute('data-name').includes(query);
      const genMatch = !genFilter || row.getAttribute('data-gen') === genFilter;
      return nameMatch && genMatch;
    });
  }

  function renderPage() {
    const tbody = document.getElementById('persons-tbody');
    const filtered = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    
    // Clamp current page
    if (currentPage >= totalPages) currentPage = totalPages - 1;
    if (currentPage < 0) currentPage = 0;
    
    const start = currentPage * PAGE_SIZE;
    const pageRows = filtered.slice(start, start + PAGE_SIZE);
    
    tbody.innerHTML = '';
    if (pageRows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: var(--space-xl);">未找到匹配的族人</td></tr>';
    } else {
      pageRows.forEach(function(row) { tbody.appendChild(row.cloneNode(true)); });
    }
    
    document.getElementById('total-count').textContent = '共 ' + filtered.length + ' 人';
    document.getElementById('page-info').textContent = (totalPages > 0 ? (currentPage + 1) : 0) + ' / ' + totalPages;
    document.getElementById('prev-page').disabled = currentPage <= 0;
    document.getElementById('next-page').disabled = currentPage >= totalPages - 1;
  }

  function changePage(delta) {
    currentPage += delta;
    renderPage();
  }

  document.getElementById('search-input').addEventListener('input', function() {
    currentPage = 0;
    renderPage();
  });
  document.getElementById('gen-filter').addEventListener('change', function() {
    currentPage = 0;
    renderPage();
  });

  renderPage();
</script>
`;
  return c.html(pageShell("族人", content, { currentPage: "persons" }));
});

// ─── /person/:id → Person Detail ─────────────────────────────────────────

app.get("/person/:id", (c) => {
  if (!project) {
    return c.html(
      pageShell("族人详情", '<div class="empty-state"><i class="fa-regular fa-user-slash"></i><p>请加载项目后查看</p></div>', { currentPage: "person-detail", activePage: "persons" }),
    );
  }

  const id = c.req.param("id");
  const allPersons = project.getAllPersons();
  const person = allPersons.find((p) => p.id === id);

  if (!person) {
    return c.html(
      pageShell("未找到族人",
        `<div class="empty-state">
          <i class="fa-regular fa-user-slash"></i>
          <p>未找到该族人 · ID ${escapeHtml(id)} 不存在</p>
          <a href="/persons" class="back-link" style="justify-content:center;margin-top:var(--space-md);"><i class="fa-regular fa-arrow-left"></i> 返回族人列表</a>
        </div>`,
        { currentPage: "person-detail", activePage: "persons" },
      ),
    );
  }

  // Resolve relationships
  const allRelationships = project.getAllRelationships();

  // Build a map of person ID -> person for quick lookup
  const personMap = new Map(allPersons.map((p) => [p.id, p]));

  const parents: PersonDetailData["parents"] = [];
  const spouses: PersonDetailData["spouses"] = [];
  const children: PersonDetailData["children"] = [];
  const siblings: PersonDetailData["siblings"] = [];

  for (const rel of allRelationships) {
    if (rel.type === "parent_child") {
      if (rel.child === id) {
        // This person is the child — find the parent
        const parentPerson = personMap.get(rel.parent);
        if (parentPerson) parents.push({ person: parentPerson, relation: rel });
      }
      if (rel.parent === id) {
        // This person is the parent — find the child
        const childPerson = personMap.get(rel.child ?? "");
        if (childPerson) children.push({ person: childPerson, relation: rel });
      }
    } else if (rel.type === "spouse") {
      const otherId = rel.person1 === id ? rel.person2 : rel.person1;
      const spousePerson = personMap.get(otherId);
      if (spousePerson) spouses.push({ person: spousePerson, relation: rel });
    } else if (rel.type === "sibling") {
      const otherId = rel.person1 === id ? rel.person2 : rel.person1;
      const siblingPerson = personMap.get(otherId);
      if (siblingPerson) siblings.push({ person: siblingPerson, relation: rel });
    } else if (rel.type === "adoption") {
      if (rel.child === id) {
        const parentPerson = personMap.get(rel.parent);
        if (parentPerson) parents.push({ person: parentPerson, relation: rel });
      }
      if (rel.parent === id && rel.child) {
        const childPerson = personMap.get(rel.child);
        if (childPerson) children.push({ person: childPerson, relation: rel });
      }
    } else if (rel.type === "adoption_out") {
      if (rel.adoptive_child === id) {
        // This person was adopted out — show biological and adoptive parents
        const bioPerson = personMap.get(rel.biological_parent);
        if (bioPerson) parents.push({ person: bioPerson, relation: rel });
        const adoptivePerson = personMap.get(rel.adoptive_parent);
        if (adoptivePerson) parents.push({ person: adoptivePerson, relation: rel });
      }
    }
  }

  const data: PersonDetailData = { person, parents, spouses, children, siblings };
  const content = renderPersonDetail(data, allPersons);

  return c.html(pageShell("族人详情", content, { currentPage: "person-detail", activePage: "persons" }));
});

// ─── /editor → TOML editor (CodeMirror 6) ───────────────────────────────────

app.get("/editor", (_c) => {
  return _c.html(pageShell("编辑", renderEditor(), { currentPage: "editor" }));
});

// ─── /validation → Validation report ────────────────────────────────────────

app.get("/validation", (c) => {
  if (!project) {
    return c.html(
      pageShell("校验", '<div class="empty-state"><i class="fa-regular fa-circle-check"></i><p>请加载项目后查看</p></div>', { currentPage: "validation" }),
    );
  }
  const content = `
<div class="page-header">
  <h1>校验</h1>
</div>
<div id="validation-root">
  <div class="card" style="margin-bottom: var(--space-md);">
    <p style="color: var(--text-secondary);">项目已加载。点击"运行校验"以检查数据完整性。</p>
    <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-sm);">
      族人: ${project.getPersonCount()} · 世代: ${project.getGenerationCount()} · 关系: ${project.getRelationshipCount()}
    </p>
  </div>
  <button class="btn btn-primary" onclick="runValidation()">
    <i class="fa-regular fa-play"></i> 运行校验
  </button>
  <div id="validation-results" style="margin-top: var(--space-md);"></div>
</div>
<script>
async function runValidation() {
  const btn = document.querySelector('#validation-root .btn');
  const results = document.getElementById('validation-results');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-regular fa-spinner fa-spin"></i> 校验中...';
  try {
    const res = await fetch('/api/validate', { method: 'POST' });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    let html = '<div class="card" style="margin-top: var(--space-md);">';
    if (data.results && data.results.length > 0) {
      const errors = data.results.filter(r => r.level === 'L1' || r.level === 'error').length;
      const warnings = data.results.filter(r => r.level === 'L2' || r.level === 'warning').length;
      const infos = data.results.filter(r => r.level === 'L3' || r.level === 'info').length;
      const allClear = errors === 0 && warnings === 0;
      if (allClear) {
        html += '<p style="color: #2e7d32; font-weight: 600;"><i class="fa-regular fa-check-circle"></i> 校验通过，未发现问题</p>';
      } else {
        html += '<div style="margin-bottom: var(--space-sm);">';
        if (errors > 0) html += '<span class="tag tag-primary" style="margin-right: var(--space-2xs); background: var(--error-bg); color: var(--error); border-color: var(--error-border);">错误: ' + errors + '</span> ';
        if (warnings > 0) html += '<span class="tag" style="background: #fff8e1; border-color: #f0d78a; color: #92400e;">警告: ' + warnings + '</span> ';
        if (infos > 0) html += '<span class="tag">提示: ' + infos + '</span>';
        html += '</div>';
      }
      html += '<table class="data-table" style="margin-top: var(--space-sm);"><thead><tr><th>级别</th><th>消息</th><th>路径</th></tr></thead><tbody>';
      data.results.forEach(function(r) {
        const icon = r.level === 'L1' || r.level === 'error' ? '❌' : r.level === 'L2' || r.level === 'warning' ? '⚠️' : 'ℹ️';
        html += '<tr><td>' + icon + '</td><td>' + esc(r.message) + '</td><td style="font-size: var(--text-sm); color: var(--text-muted);">' + (r.path ? esc(r.path) : '—') + '</td></tr>';
      });
      html += '</tbody></table>';
    } else {
      html += '<p style="color: #2e7d32; font-weight: 600;"><i class="fa-regular fa-check-circle"></i> 校验通过，未发现问题</p>';
    }
    html += '</div>';
    results.innerHTML = html;
  } catch (err) {
    results.innerHTML = '<div class="error-banner"><i class="fa-regular fa-circle-exclamation"></i> 校验失败: ' + esc(err.message) + '</div>';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-regular fa-play"></i> 运行校验';
  }
}
function esc(s) { if (!s) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
</script>
`;
  return c.html(pageShell("校验", content, { currentPage: "validation" }));
});

// ─── /generations → Generation Manager ────────────────────────────────────

app.get("/generations", (c) => {
  if (!project) {
    return c.html(
      pageShell("世代管理", '<div class="empty-state"><i class="fa-regular fa-layer-group"></i><p>请加载项目后查看</p></div>', { currentPage: "generations" }),
    );
  }
  return c.html(pageShell("世代管理", renderGenerationMgr(), { currentPage: "generations" }));
});

// ─── /generate → Generate Output ───────────────────────────────────────────

app.get("/generate", (c) => {
  if (!project) {
    return c.html(
      pageShell("生成输出", '<div class="empty-state"><i class="fa-regular fa-file-export"></i><p>请加载项目后查看</p></div>', { currentPage: "generate" }),
    );
  }
  return c.html(pageShell("生成输出", renderGenerateOutput(), { currentPage: "generate" }));
});

// ─── /settings → Settings page ────────────────────────────────────────────

app.get("/settings", (c) => {
  if (!project) {
    return c.html(
      pageShell("设置", '<div class="empty-state"><i class="fa-regular fa-gear"></i><p>请加载项目后查看</p></div>', { currentPage: "settings" }),
    );
  }
  return c.html(pageShell("设置", renderSettings(), { currentPage: "settings" }));
});

// ─── /init → Project Init (no project loaded) ──────────────────────────────

app.get("/init", (_c) => {
  // If project is already loaded, redirect to dashboard
  if (project) {
    return _c.redirect("/");
  }
  return _c.html(pageShell("创建项目", renderInitPage(), { currentPage: "" }));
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
