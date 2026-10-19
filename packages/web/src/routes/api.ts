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
  IDManager,
  parseProject,
  generationLabel,
} from "@genealogy/core";
import type { Relationship } from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";
import { join, resolve, sep } from "node:path";
import { existsSync, readdirSync, statSync } from "node:fs";
import { getProjectPath, setProjectPath } from "../lib/state";
import { zipFiles } from "../lib/zip";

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

/** All person-ID fields of a relationship (empty for unknown types). */
function relationIdFields(rel: Relationship): string[] {
  const fields: string[] = [];
  switch (rel.type) {
    case "parent_child":
      fields.push(rel.parent);
      if (rel.child) fields.push(rel.child);
      break;
    case "spouse":
      fields.push(rel.person1, rel.person2);
      break;
    case "sibling":
      fields.push(rel.person1, rel.person2);
      break;
    case "adoption":
      fields.push(rel.parent);
      if (rel.child) fields.push(rel.child);
      break;
    case "adoption_out":
      fields.push(rel.biological_parent, rel.adoptive_parent);
      if (rel.adoptive_child) fields.push(rel.adoptive_child);
      break;
  }
  return fields;
}

/** Chinese labels for relationship types (delete-consequence display). */
const REL_TYPE_LABELS: Record<string, string> = {
  parent_child: "父母",
  spouse: "配偶",
  sibling: "兄弟",
  adoption: "收养",
  adoption_out: "出嗣",
};

/** Count descendants reachable via parent-child edges (cycle-safe BFS). */
function countDescendants(allRelationships: Relationship[], startId: string): number {
  const childrenMap = new Map<string, string[]>();
  const addChild = (parent: string, child: string) => {
    const list = childrenMap.get(parent);
    if (list) list.push(child);
    else childrenMap.set(parent, [child]);
  };
  for (const rel of allRelationships) {
    if (rel.type === "parent_child") {
      if (rel.parent && rel.child) addChild(rel.parent, rel.child);
    } else if (rel.type === "adoption") {
      if (rel.parent && rel.child) addChild(rel.parent, rel.child);
    } else if (rel.type === "adoption_out") {
      if (rel.biological_parent && rel.adoptive_child) {
        addChild(rel.biological_parent, rel.adoptive_child);
      }
    }
  }
  const visited = new Set<string>([startId]);
  const queue = [startId];
  let count = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const child of childrenMap.get(current) ?? []) {
      if (!visited.has(child)) {
        visited.add(child);
        queue.push(child);
        count++;
      }
    }
  }
  return count;
}

/** 递归收集目录下全部文件（相对路径 + 字节大小，按路径排序）。 */
function listFiles(root: string): Array<{ path: string; size: number }> {
  const out: Array<{ path: string; size: number }> = [];
  const walk = (dir: string, rel: string) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, ent.name);
      const relPath = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(abs, relPath);
      else if (ent.isFile()) out.push({ path: relPath, size: statSync(abs).size });
    }
  };
  if (existsSync(root)) walk(root, "");
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * 以附件返回字节。filename 用 ASCII 兜底，filename* 带上项目名（可含中文）。
 * 预览地址不加这个头，避免 iframe 被当成下载。
 */
function attachment(
  bytes: Uint8Array,
  contentType: string,
  utf8Name: string,
  asciiName: string,
): Response {
  const cleaned = utf8Name.replace(/[\r\n"]/g, "").trim() || asciiName;
  const encoded = encodeURIComponent(cleaned);
  return new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encoded}`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function registerApiRoutes(app: Hono): void {
  // ─── GET /api/project ─────────────────────────────────────────────────────
  app.get("/api/project", (c) => {
    const project = currentProject();
    const meta = project.getMetadata();
    return c.json({
      name: meta.name,
      title: meta.title ?? "",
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
    const body = await c.req.json<{ name?: string; description?: string; title?: string }>();
    const { name, description, title } = body;
    if (!name || typeof name !== "string") {
      return c.json({ error: "Project name is required" }, 400);
    }
    const ok = new Project(p).updateMetadata(name, description ?? "", title);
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
      label: generationLabel(gen.number, gen.generationName),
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
      label: generationLabel(g.number, g.generationName),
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
    const body: { template?: string; format?: "html" | "both" | "pdf" } = await c.req
      .json<{ template?: string; format?: "html" | "both" | "pdf" }>()
      .catch(() => ({}));
    const template = body.template ?? "default";
    // format: html | both | pdf（默认 html；兼容旧 pdf:boolean 参数）
    const legacyPdf = (body as { pdf?: boolean }).pdf;
    const format = body.format ?? (legacyPdf ? "both" : "html");
    const outputDir = join(p, "output");
    const generator = new Generator(data);
    if (format === "html" || format === "both") {
      generator.registerPlugin(new HtmlOutputPlugin(reactRenderer, template, p));
    }
    if (format === "pdf" || format === "both") {
      generator.registerPlugin(new PdfOutputPlugin(reactRenderer));
    }
    await generator.generateAll(outputDir);
    // 返回真实生成文件清单：预览/下载列表直接使用，不额外造假文件
    const files = listFiles(outputDir);
    return c.json({ success: true, outputDir, format, template, message: "生成成功.", files });
  });

  // ─── GET /api/generate/download?format=html|pdf ───────────────────────────
  // HTML：把站点（不含 pdf）打成 zip，以附件返回。
  // PDF：genealogy.pdf 以附件返回，浏览器弹出保存框。预览仍走 /output/* 内嵌。
  app.get("/api/generate/download", async (c) => {
    const format = c.req.query("format");
    const outputDir = join(projectPath(), "output");
    const projectName = currentProject().getMetadata().name.trim() || "族谱";

    if (format === "pdf") {
      const pdfPath = join(outputDir, "genealogy.pdf");
      if (!existsSync(pdfPath)) return c.json({ error: "尚未生成 PDF" }, 404);
      const bytes = await Bun.file(pdfPath).bytes();
      return attachment(bytes, "application/pdf", `${projectName}.pdf`, "genealogy.pdf");
    }

    if (format === "html") {
      const paths = listFiles(outputDir)
        .map((file) => file.path)
        .filter((path) => !path.toLowerCase().endsWith(".pdf"));
      if (!paths.includes("index.html")) return c.json({ error: "尚未生成 HTML 站点" }, 404);
      const bytes = zipFiles(outputDir, paths);
      return attachment(bytes, "application/zip", `${projectName}.zip`, "genealogy-site.zip");
    }

    return c.json({ error: "format 须为 html 或 pdf" }, 400);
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
      birth_text?: string;
      death_month?: number;
      death_day?: number;
      death_text?: string;
      birth_order?: number;
      birth_order_text?: string;
      story?: string;
      photos?: string[];
      married_to?: string;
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
      birth_text: body.birth_text,
      death_month: body.death_month,
      death_day: body.death_day,
      death_text: body.death_text,
      birth_order: body.birth_order,
      birth_order_text: body.birth_order_text,
      story: body.story,
      photos: body.photos,
      married_to: body.married_to,
    });
    await new TomlDataSource(p).saveGeneration(body.generation, generation);
    return c.json({ success: true, id: personId });
  });

  // ─── GET /api/persons/:id/delete-info ────────────────────────────────────
  app.get("/api/persons/:id/delete-info", (c) => {
    const data = parseProject(projectPath());
    const personId = c.req.param("id");
    const allPersons = data.generations.flatMap((g) => g.persons);
    const target = allPersons.find((pp) => pp.id === personId);
    if (!target) return c.json({ error: `Person not found: ${personId}` }, 404);
    const allRelationships = data.generations.flatMap((g) => g.relationships);
    const personMap = new Map(allPersons.map((pp) => [pp.id, pp]));

    // Direct relations referencing the target, with counterpart names resolved.
    const relations: Array<{ type: string; label: string; counterpartId: string; counterpartName: string }> = [];
    for (const rel of allRelationships) {
      const fields = relationIdFields(rel);
      if (!fields.includes(personId)) continue;
      for (const counterpartId of fields) {
        if (counterpartId === personId) continue;
        const counterpart = personMap.get(counterpartId);
        relations.push({
          type: rel.type,
          label: REL_TYPE_LABELS[rel.type] ?? rel.type,
          counterpartId,
          counterpartName: counterpart?.name ?? counterpartId,
        });
      }
    }

    // Descendants reachable along parent-child edges (incl. adoption).
    const descendantCount = countDescendants(allRelationships, personId);

    // Orphans: persons (excluding target + gen01) left with no relations once
    // the target and all referencing relations are removed.
    const connectedIds = new Set<string>();
    for (const rel of allRelationships) {
      const fields = relationIdFields(rel);
      if (fields.includes(personId)) continue;
      for (const f of fields) connectedIds.add(f);
    }
    const orphanIds: string[] = [];
    const orphanNames: string[] = [];
    for (const pp of allPersons) {
      if (pp.id === personId) continue;
      if (connectedIds.has(pp.id)) continue;
      const parsed = IDManager.parseId(pp.id);
      if (parsed && parsed.generation === 1) continue;
      orphanIds.push(pp.id);
      orphanNames.push(pp.name);
    }

    // Photos: references remaining after this person is gone.
    const photos: Array<{ path: string; refCountAfterDelete: number }> = [];
    for (const photoPath of target.photos ?? []) {
      let refs = 0;
      for (const pp of allPersons) {
        if (pp.photos?.includes(photoPath)) refs++;
      }
      photos.push({ path: photoPath, refCountAfterDelete: refs - 1 });
    }

    return c.json({
      person: { id: target.id, name: target.name, gender: target.gender },
      relations,
      descendantCount,
      orphanIds,
      orphanNames,
      photos,
    });
  });

  // ─── PUT /api/persons/:id ────────────────────────────────────────────────
  app.put("/api/persons/:id", async (c) => {
    const p = projectPath();
    const personId = c.req.param("id");
    const body = await c.req.json<{
      courtesy_name?: string;
      gender?: string;
      birth_year?: number;
      birth_month?: number;
      birth_day?: number;
      birth_text?: string;
      death_year?: number;
      death_month?: number;
      death_day?: number;
      death_text?: string;
      birth_order?: number;
      birth_order_text?: string;
      story?: string;
      photos?: string[];
      married_to?: string;
    }>();
    // Find person in the generation file matching their ID prefix
    const genNum = (() => {
      const m = personId.match(/^(?:gen|geneal_)(\d{2})_/);
      return m ? parseInt(m[1], 10) : NaN;
    })();
    if (isNaN(genNum)) return c.json({ error: "Invalid person ID" }, 400);
    const generation = await new TomlDataSource(p).loadGeneration(genNum);
    const idx = generation.persons.findIndex((pp) => pp.id === personId);
    if (idx === -1) return c.json({ error: "Person not found" }, 404);
    // Merge: overwrite only provided non-identity fields
    const existing = generation.persons[idx];
    const updated = { ...existing }; // preserve id, name unchanged
    if (body.courtesy_name !== undefined) updated.courtesy_name = body.courtesy_name || undefined;
    if (body.gender !== undefined) updated.gender = body.gender === "男" || body.gender === "male" ? "male" : body.gender === "女" || body.gender === "female" ? "female" : undefined;
    if (body.birth_year !== undefined) updated.birth_year = body.birth_year || undefined;
    if (body.birth_month !== undefined) updated.birth_month = body.birth_month || undefined;
    if (body.birth_day !== undefined) updated.birth_day = body.birth_day || undefined;
    if (body.birth_text !== undefined) updated.birth_text = body.birth_text || undefined;
    if (body.death_year !== undefined) updated.death_year = body.death_year || undefined;
    if (body.death_month !== undefined) updated.death_month = body.death_month || undefined;
    if (body.death_day !== undefined) updated.death_day = body.death_day || undefined;
    if (body.death_text !== undefined) updated.death_text = body.death_text || undefined;
    if (body.birth_order !== undefined) updated.birth_order = body.birth_order || undefined;
    if (body.birth_order_text !== undefined) updated.birth_order_text = body.birth_order_text || undefined;
    if (body.story !== undefined) updated.story = body.story || undefined;
    if (body.married_to !== undefined) updated.married_to = body.married_to || undefined;
    if (body.photos !== undefined) updated.photos = body.photos;
    generation.persons[idx] = updated;
    await new TomlDataSource(p).saveGeneration(genNum, generation);
    return c.json({ success: true });
  });

  // ─── DELETE /api/persons/:id ─────────────────────────────────────────────
  app.delete("/api/persons/:id", async (c) => {
    const p = projectPath();
    const personId = c.req.param("id");
    if (c.req.header("X-Confirm-Delete") !== "true") {
      return c.json({ error: "Confirmation header required" }, 400);
    }
    const data = parseProject(p);
    // Find person in which generation
    let targetGen: number | null = null;
    for (const gen of data.generations) {
      if (gen.persons.some((pp) => pp.id === personId)) { targetGen = gen.number; break; }
    }
    if (targetGen === null) return c.json({ error: "Person not found" }, 404);
    // Collect ALL generation numbers that have relations referencing target ID
    const affectedGens = new Set<number>();
    for (const gen of data.generations) {
      for (const rel of gen.relationships) {
        if (relationIdFields(rel).includes(personId)) affectedGens.add(gen.number);
      }
    }
    // Process each affected generation: remove person or filter relations, then save
    const results: Promise<void>[] = [];
    for (const genNum of affectedGens) {
      const gen = await new TomlDataSource(p).loadGeneration(genNum);
      if (genNum === targetGen) {
        gen.persons = gen.persons.filter((pp) => pp.id !== personId);
      }
      gen.relationships = gen.relationships.filter((rel) => !relationIdFields(rel).includes(personId));
      results.push(new TomlDataSource(p).saveGeneration(genNum, gen));
    }
    // Also save target gen if not already in affectedGens (empty-person generation)
    if (!affectedGens.has(targetGen)) {
      const gen = await new TomlDataSource(p).loadGeneration(targetGen);
      gen.persons = gen.persons.filter((pp) => pp.id !== personId);
      results.push(new TomlDataSource(p).saveGeneration(targetGen, gen));
    }
    await Promise.all(results);
    return c.json({ success: true });
  });

  // ─── POST /api/editor/relation ────────────────────────────────────────────
  app.post("/api/editor/relation", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{ type: string; person1: string; person2: string; notes?: string }>();
    const genNum = (() => {
      const m = (body.person1 || "").match(/^(?:gen|geneal_)(\d{2})_/);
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
    // Dedup: reject an identical relation that already exists (spouse/sibling
    // match directionless, parent_child is positional).
    const allRel = parseProject(p).generations.flatMap((g) => g.relationships);
    const dup = allRel.some((r) => {
      if (r.type !== relation.type) return false;
      const a = r as Record<string, string | undefined>;
      const b = relation as Record<string, string | undefined>;
      switch (r.type) {
        case "parent_child":
          return a.parent === b.parent && a.child === b.child;
        case "spouse":
        case "sibling":
          return (a.person1 === b.person1 && a.person2 === b.person2)
            || (a.person1 === b.person2 && a.person2 === b.person1);
        default:
          return false;
      }
    });
    if (dup) return c.json({ error: "该关系已存在" }, 409);
    const generation = await new TomlDataSource(p).loadGeneration(genNum);
    generation.relationships.push(relation as never);
    await new TomlDataSource(p).saveGeneration(genNum, generation);
    return c.json({ success: true });
  });

  // ─── DELETE /api/editor/relation ─────────────────────────────────────────
  app.delete("/api/editor/relation", async (c) => {
    const p = projectPath();
    const body = await c.req.json<{
      type: string;
      parent?: string;
      child?: string;
      person1?: string;
      person2?: string;
    }>();
    const data = parseProject(p);
    let removed = 0;
    for (const gen of data.generations) {
      const before = gen.relationships.length;
      gen.relationships = gen.relationships.filter((rel) => {
        if (rel.type !== body.type) return true;
        const r = rel as Record<string, string | undefined>;
        switch (rel.type) {
          case "parent_child":
            return !(r.parent === body.parent && r.child === body.child);
          case "spouse":
          case "sibling":
            return !((r.person1 === body.person1 && r.person2 === body.person2)
                  || (r.person1 === body.person2 && r.person2 === body.person1));
          default:
            return true;
        }
      });
      removed += before - gen.relationships.length;
      if (before !== gen.relationships.length) {
        await new TomlDataSource(p).saveGeneration(gen.number, gen);
      }
    }
    if (removed === 0) return c.json({ error: "关系未找到" }, 404);
    return c.json({ success: true, removed });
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
