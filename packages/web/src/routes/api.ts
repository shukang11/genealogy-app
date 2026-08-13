/**
 * API Routes — thin relay to @genealogy/core.
 *
 * The web package never reads/writes source data or images directly. Every
 * write goes through core (Project / TomlDataSource / ResourceManager), so
 * there are no readFileSync/writeFileSync/cpSync/rmSync calls here.
 */
import type { Hono } from "hono";
import {
  Project,
  Generator,
  HtmlOutputPlugin,
  PdfOutputPlugin,
  TomlDataSource,
  Validator,
  ResourceManager,
} from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";
import { join, resolve, sep } from "node:path";
import { getProjectPath, setProjectPath } from "../lib/state";

/** Get the active project path or throw (→ onError 500). */
function projectPath(): string {
  const p = getProjectPath();
  if (!p) throw new Error("No project loaded");
  return p;
}

/** Load a fresh Project instance (parses + validates from disk). */
function currentProject(): Project {
  const project = new Project(projectPath());
  project.load();
  return project;
}

export function registerApiRoutes(app: Hono): void {
  // ─── GET /api/project ─────────────────────────────────────────────────────
  app.get("/api/project", (c) => {
    const project = currentProject();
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

  // ─── PUT /api/project ─────────────────────────────────────────────────────
  app.put("/api/project", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{ name?: string; description?: string }>();
    const { name, description } = body;
    if (!name || typeof name !== "string") {
      return c.json({ error: "Project name is required" }, 400);
    }
    const ok = new Project(p).updateMetadata(name, description ?? "");
    if (!ok) return c.json({ error: "Failed to update project" }, 500);
    return c.json({ success: true });
  });

  // ─── DELETE /api/project ──────────────────────────────────────────────────
  app.delete("/api/project", async (c) => {
    const p = projectPath();
    if (c.req.header("X-Confirm-Delete") !== "true") {
      return c.json({ error: "Confirmation header required" }, 400);
    }
    const ok = new Project(p).deleteProject();
    if (!ok) return c.json({ error: "Failed to delete project" }, 500);
    setProjectPath(null);
    return c.json({ success: true });
  });

  // ─── GET /api/generations ─────────────────────────────────────────────────
  app.get("/api/generations", (c) => {
    const project = currentProject();
    const generations = project.getGenerations().map((gen) => ({
      number: gen.number,
      name: gen.generationName,
      character: gen.character ?? "",
      personCount: gen.persons.length,
      relationshipCount: gen.relationships.length,
    }));
    return c.json(generations);
  });

  // ─── GET /api/generations/detail ──────────────────────────────────────────
  app.get("/api/generations/detail", (c) => {
    const project = currentProject();
    const details = project.getGenerations().map((g) => ({
      number: g.number,
      dirName: g.dirName,
      generationName: g.generationName,
      character: g.character ?? "",
      personCount: g.persons.length,
      relationshipCount: g.relationships.length,
    }));
    return c.json(details);
  });

  // ─── DELETE /api/generations/:number ──────────────────────────────────────
  app.delete("/api/generations/:number", (c) => {
    const project = currentProject();
    const num = parseInt(c.req.param("number"), 10);
    if (isNaN(num)) return c.json({ error: "Invalid generation number" }, 400);
    const genData = project.getGenerations().find((g) => g.number === num);
    if (!genData) return c.json({ error: `Generation ${num} not found` }, 404);
    if (genData.persons.length > 0) {
      return c.json({ error: "Generation has persons and cannot be deleted" }, 400);
    }
    if (!project.deleteGeneration(num)) {
      return c.json({ error: "Failed to delete generation" }, 500);
    }
    return c.json({ success: true });
  });

  // ─── POST /api/generations ────────────────────────────────────────────────
  app.post("/api/generations", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{ number: string; name?: string; character?: string }>();
    const num = parseInt(body.number, 10);
    if (isNaN(num)) return c.json({ error: "Invalid number" }, 400);
    const name = body.name || `第${num}世`;
    const character = body.character || "";
    const added = new Project(p).addTomlGeneration(num, name, character);
    if (!added) {
      return c.json({ error: "Generation already exists or could not be created" }, 400);
    }
    return c.json({ success: true });
  });

  // ─── GET /api/persons ─────────────────────────────────────────────────────
  app.get("/api/persons", (c) => {
    const project = currentProject();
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

  // ─── GET /api/persons/:id ─────────────────────────────────────────────────
  app.get("/api/persons/:id", (c) => {
    const project = currentProject();
    const id = c.req.param("id");
    const allPersons = project.getAllPersons();
    const person = allPersons.find((p) => p.id === id);
    if (!person) return c.json({ error: `Person not found: ${id}` }, 404);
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
          return rel.biological_parent === id || rel.adoptive_parent === id || rel.adoptive_child === id;
        case "sibling":
          return rel.person1 === id || rel.person2 === id;
        default:
          return false;
      }
    });
    return c.json({ person, relationships: relatedRelationships });
  });

  // ─── GET /api/relationships ───────────────────────────────────────────────
  app.get("/api/relationships", (c) => {
    const project = currentProject();
    return c.json(project.getAllRelationships());
  });

  // ─── POST /api/validate ───────────────────────────────────────────────────
  app.post("/api/validate", async (c) => {
    const p = projectPath();
    try {
      const data = new Project(p).load();
      const results = new Validator(data).validateProject();
      const persons = data.generations.reduce((s, g) => s + g.persons.length, 0);
      const relationships = data.generations.reduce((s, g) => s + g.relationships.length, 0);
      return c.json({
        valid: results.filter((r) => r.type === "error").length === 0,
        results,
        summary: {
          persons,
          generations: data.generations.length,
          relationships,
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

  // ─── POST /api/project/init ───────────────────────────────────────────────
  app.post("/api/project/init", async (c) => {
    if (getProjectPath()) return c.json({ error: "Project already loaded" }, 400);
    const body = await c.req.json<{ name: string; description?: string }>();
    const { name, description } = body;
    if (!name || typeof name !== "string") {
      return c.json({ error: "Project name is required" }, 400);
    }
    const projectsRoot = join(process.cwd(), "projects");
    const requestedDir = c.req.query("dir");
    const projectsDir = requestedDir
      ? resolve(requestedDir)
      : projectsRoot;
    if (!projectsDir.startsWith(resolve(projectsRoot) + sep)) {
      return c.json({ error: "Invalid directory" }, 400);
    }
    const projectDir = join(projectsDir, name.replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_"));
    const newProject = new Project(projectDir);
    const created = newProject.createProject(name, description || "");
    if (!created) {
      return c.json({ error: "Project directory already exists or could not be created" }, 400);
    }
    setProjectPath(projectDir);
    return c.json({ success: true, path: projectDir });
  });

  // ─── POST /api/generate ───────────────────────────────────────────────────
  app.post("/api/generate", async (c) => {
    const p = projectPath();
    const project = new Project(p);
    const data = project.load();
    const body: { template?: string; pdf?: boolean } = await c.req
      .json<{ template?: string; pdf?: boolean }>()
      .catch(() => ({}));
    const template = body.template ?? "default";
    const outputDir = join(p, "output");
    const generator = new Generator(data);
    generator.registerPlugin(new HtmlOutputPlugin(reactRenderer, template, p));
    if (body.pdf) {
      generator.registerPlugin(new PdfOutputPlugin(reactRenderer));
    }
    await generator.generateAll(outputDir);
    return c.json({ success: true, outputDir, message: "HTML generated successfully." });
  });

  // ─── GET /api/editor/list ─────────────────────────────────────────────────
  app.get("/api/editor/list", (c) => {
    const project = currentProject();
    const dirs = project.getGenerations().map((gen) => ({
      number: gen.number,
      name: gen.dirName,
      path: `${gen.dirName}/persons.toml`,
      personCount: gen.persons.length,
    }));
    return c.json(dirs);
  });

  // ─── GET /api/editor/file?gen=n ───────────────────────────────────────────
  app.get("/api/editor/file", async (c) => {
    const p = projectPath();
    const genStr = c.req.query("gen");
    const genNum = genStr ? parseInt(genStr, 10) : NaN;
    if (isNaN(genNum)) return c.json({ error: "Missing or invalid gen query parameter" }, 400);
    const generation = await new TomlDataSource(p).loadGeneration(genNum);
    return c.json({ number: genNum, generation });
  });

  // ─── POST /api/editor/save ────────────────────────────────────────────────
  app.post("/api/editor/save", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{ number: number; generation: unknown }>();
    const { number, generation } = body;
    if (!number || !generation) {
      return c.json({ error: "Missing generation number or data" }, 400);
    }
    await new TomlDataSource(p).saveGeneration(number, generation as never);
    return c.json({ success: true });
  });

  // ─── POST /api/editor/add ─────────────────────────────────────────────────
  app.post("/api/editor/add", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{
      generation: number;
      name: string;
      courtesy_name?: string;
      gender?: string;
      birth_year?: number;
      death_year?: number;
      birth_month?: number;
      birth_day?: number;
      death_month?: number;
      death_day?: number;
      birth_order?: number;
      birth_order_text?: string;
    }>();
    const generation = await new TomlDataSource(p).loadGeneration(body.generation);
    const genStr = String(generation.number).padStart(2, "0");
    const cleanName = (body.name || "person").replace(/[^a-zA-Z\u4e00-\u9fff]/g, "") || "person";
    let maxSuffix = 0;
    for (const pp of generation.persons) {
      const m = pp.id.match(new RegExp(`^gen${genStr}_${cleanName}_(\\d+)$`));
      if (m) maxSuffix = Math.max(maxSuffix, parseInt(m[1], 10));
    }
    const personId = `gen${genStr}_${cleanName}_${String(maxSuffix + 1).padStart(3, "0")}`;
    generation.persons.push({
      id: personId,
      name: body.name,
      gender: body.gender === "男" || body.gender === "male" ? "male" : body.gender === "女" || body.gender === "female" ? "female" : undefined,
      courtesy_name: body.courtesy_name,
      birth_year: body.birth_year,
      death_year: body.death_year,
      birth_month: body.birth_month,
      birth_day: body.birth_day,
      death_month: body.death_month,
      death_day: body.death_day,
      birth_order: body.birth_order,
      birth_order_text: body.birth_order_text,
    });
    await new TomlDataSource(p).saveGeneration(body.generation, generation);
    return c.json({ success: true, id: personId });
  });

  // ─── POST /api/editor/relation ────────────────────────────────────────────
  app.post("/api/editor/relation", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{ type: string; person1: string; person2: string; notes?: string }>();
    const genNum = (() => {
      const m = (body.person1 || "").match(/^gen(\d{2})_/);
      return m ? parseInt(m[1], 10) : NaN;
    })();
    if (isNaN(genNum)) return c.json({ error: "Invalid person1 ID" }, 400);
    // Map generic person1/person2 onto the schema-specific relationship fields
    // so the saved TOML validates on the next load.
    let relation: Record<string, unknown>;
    switch (body.type) {
      case "parent_child":
        relation = { type: "parent_child", parent: body.person1, child: body.person2 };
        break;
      case "spouse":
        relation = { type: "spouse", person1: body.person1, person2: body.person2 };
        break;
      case "sibling":
        relation = { type: "sibling", person1: body.person1, person2: body.person2 };
        break;
      default:
        return c.json({ error: "Unsupported relationship type" }, 400);
    }
    if (body.notes) relation.notes = body.notes;
    const generation = await new TomlDataSource(p).loadGeneration(genNum);
    generation.relationships.push(relation as never);
    await new TomlDataSource(p).saveGeneration(genNum, generation);
    return c.json({ success: true });
  });

  // ─── POST /api/resources ──────────────────────────────────────────────────
  app.post("/api/resources", async (c) => {
    const p = projectPath();
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return c.json({ error: "Missing multipart 'file'" }, 400);
    const MAX_SIZE = 10 * 1024 * 1024; // 10 MiB
    if (file.size > MAX_SIZE) {
      return c.json({ error: "File too large (max 10MB)" }, 413);
    }
    const buffer = new Uint8Array(await file.arrayBuffer());
    const path = await new ResourceManager(p).addResource({
      buffer,
      filename: file.name,
    });
    return c.json({ path });
  });

  // ─── GET /api/resources ───────────────────────────────────────────────────
  app.get("/api/resources", (c) => {
    const p = projectPath();
    return c.json(new ResourceManager(p).listResources());
  });

  // ─── GET /api/resources/references?name= ──────────────────────────────────
  app.get("/api/resources/references", (c) => {
    const p = projectPath();
    const name = c.req.query("name");
    if (!name) return c.json({ error: "Missing name query parameter" }, 400);
    const data = new Project(p).load();
    const count = new ResourceManager(p).countReferences(data, name);
    return c.json({ count });
  });

  // ─── DELETE /api/resources/:name ──────────────────────────────────────────
  app.delete("/api/resources/:name", (c) => {
    const p = projectPath();
    const name = c.req.param("name");
    if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) {
      return c.json({ error: "Invalid resource name" }, 400);
    }
    const data = new Project(p).load();
    const references = new ResourceManager(p).countReferences(data, name);
    if (references > 0) {
      return c.json({ error: "Resource is still referenced", references }, 409);
    }
    const removed = new ResourceManager(p).removeResource(name);
    if (!removed) return c.json({ error: "Resource not found" }, 404);
    return c.json({ success: true });
  });
}
