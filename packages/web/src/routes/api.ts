/**
 * API Routes — all /api/* endpoints for project CRUD, persons, generations,
 * validation, editor, and generation output.
 */
import type { Hono } from "hono";
import { Generator, HtmlOutputPlugin } from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";
import { join } from "node:path";
import { existsSync, readFileSync, writeFileSync, readdirSync, type Dirent } from "node:fs";
import { project, projectData, projectPath, setProject, clearProject } from "../lib/state";
import { Project } from "@genealogy/core";

export function registerApiRoutes(app: Hono): void {
  // ─── GET /api/project ─────────────────────────────────────────────────────
  app.get("/api/project", (c) => {
    if (!project) return c.json({ error: "No project loaded" }, 500);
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
    if (!project || !projectPath) return c.json({ error: "No project loaded" }, 500);
    try {
      const body = await c.req.json<{ name?: string; description?: string }>();
      const { name, description } = body;
      if (!name || typeof name !== "string") {
        return c.json({ error: "Project name is required" }, 400);
      }
      const yamlPath = join(projectPath, "genealogy.yaml");
      let yaml = readFileSync(yamlPath, "utf-8");
      const lines = yaml.split("\n");
      const newLines = lines.map((line: string) => {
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

  // ─── DELETE /api/project ──────────────────────────────────────────────────
  app.delete("/api/project", async (c) => {
    if (!project || !projectPath) return c.json({ error: "No project loaded" }, 500);
    const confirmHeader = c.req.header("X-Confirm-Delete");
    if (confirmHeader !== "true") return c.json({ error: "Confirmation header required" }, 400);
    try {
      const { rmSync } = await import("node:fs");
      rmSync(projectPath, { recursive: true, force: true });
      clearProject();
      return c.json({ success: true });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to delete project" }, 500);
    }
  });

  // ─── GET /api/generations ─────────────────────────────────────────────────
  app.get("/api/generations", (c) => {
    if (!project || !projectData) return c.json({ error: "No project loaded" }, 500);
    const generations = projectData.generations.map((gen) => ({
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

  // ─── DELETE /api/generations/:number ──────────────────────────────────────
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

  // ─── POST /api/generations ────────────────────────────────────────────────
  app.post("/api/generations", async (c) => {
    if (!project) return c.json({ error: "No project loaded" }, 500);
    try {
      const body = await c.req.json<{ number: string; name?: string; character?: string }>();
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

  // ─── GET /api/persons ─────────────────────────────────────────────────────
  app.get("/api/persons", (c) => {
    if (!project) return c.json({ error: "No project loaded" }, 500);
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
    if (!project) return c.json({ error: "No project loaded" }, 500);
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
    if (!project) return c.json({ error: "No project loaded" }, 500);
    return c.json(project.getAllRelationships());
  });

  // ─── POST /api/validate ───────────────────────────────────────────────────
  app.post("/api/validate", async (c) => {
    if (!project) return c.json({ error: "No project loaded" }, 500);
    if (!projectPath) return c.json({ error: "No project path" }, 500);
    try {
      const fresh = new Project(projectPath);
      const data = fresh.load();
      setProject(fresh, data, projectPath);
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

  // ─── POST /api/project/init ───────────────────────────────────────────────
  app.post("/api/project/init", async (c) => {
    if (project) return c.json({ error: "Project already loaded" }, 400);
    try {
      const body = await c.req.json<{ name: string; description?: string }>();
      const { name, description } = body;
      if (!name || typeof name !== "string") {
        return c.json({ error: "Project name is required" }, 400);
      }
      const projectsDir = c.req.query("dir") || join(process.cwd(), "projects");
      const projectDir = join(projectsDir, name.replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_"));
      const newProject = new Project(projectDir);
      const created = newProject.createProject(name, description || "");
      if (!created) {
        return c.json({ error: "Project directory already exists or could not be created" }, 400);
      }
      setProject(newProject, newProject.load(), projectDir);
      return c.json({ success: true, path: projectDir });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to create project" }, 500);
    }
  });

  app.post("/api/generate", async (c) => {
    if (!projectData || !projectPath) return c.json({ error: "No project loaded" }, 500);
    const [{ Generator, HtmlOutputPlugin }, { reactRenderer }] = await Promise.all([
      import("@genealogy/core"),
      import("@genealogy/renderer"),
    ]);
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
        { success: false, error: err instanceof Error ? err.message : "Unknown error" },
        500,
      );
    }
  });

  // ─── GET /api/editor/list ─────────────────────────────────────────────────
  app.get("/api/editor/list", (c) => {
    if (!projectPath) return c.json({ error: "No project loaded" }, 500);
    try {
      const dirs = readdirSync(projectPath, { withFileTypes: true })
        .filter((d: Dirent) => d.isDirectory() && /^gen\d{2}_.+$/.test(d.name))
        .map((d: Dirent) => {
          const personsFile = join(projectPath, d.name, "persons.toml");
          return {
            name: d.name,
            path: `${d.name}/persons.toml`,
            exists: existsSync(personsFile),
          };
        });
      return c.json(dirs);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to list files" }, 500);
    }
  });

  // ─── GET /api/editor/file ─────────────────────────────────────────────────
  app.get("/api/editor/file", (c) => {
    if (!projectPath) return c.json({ error: "No project loaded" }, 500);
    const path = c.req.query("path");
    if (!path) return c.json({ error: "Missing path query parameter" }, 400);
    const filePath = join(projectPath, path);
    if (!existsSync(filePath)) return c.json({ error: "File not found" }, 404);
    try {
      const content = readFileSync(filePath, "utf-8");
      return c.json({ content });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to read file" }, 500);
    }
  });

  // ─── POST /api/editor/save ────────────────────────────────────────────────
  app.post("/api/editor/save", async (c) => {
    if (!projectPath) return c.json({ error: "No project loaded" }, 500);
    try {
      const body = await c.req.json<{ path: string; content: string }>();
      const { path, content } = body;
      if (!path || content === undefined) return c.json({ error: "Missing path or content" }, 400);
      const filePath = join(projectPath, path);
      writeFileSync(filePath, content, "utf-8");
      return c.json({ success: true });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : "Failed to save file" }, 500);
    }
  });
}
