/**
 * API Routes — thin relay to @genealogy/core.
 *
 * The web package never reads/writes source data or images directly. Every
 * write goes through core (Project / family-edit / ResourceManager), so
 * there are no readFileSync/writeFileSync/cpSync/rmSync calls here.
 */
import type { Context, Hono } from "hono";
import {
  FamilyEditError,
  Project,
  HtmlOutputPlugin,
  PdfOutputPlugin,
  ResourceManager,
  generationLabel,
  loadFamily,
  loadIssues,
  loadProject,
  runOutputPlugins,
  writeFamily,
  addPerson,
  addPersonWithRelations,
  addRelation,
  addRelative,
  personsOf,
  removePerson,
  removeRelation,
  updatePerson,
} from "@genealogy/core";
import type {
  AddPersonWithRelationsSpec,
  AddRelativeSpec,
  DraftPerson,
  DraftRelation,
  Family,
  NewPerson,
  Relationship,
  RelativeTarget,
} from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";
import { join, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { getProjectPath, setProjectPath } from "../lib/state";
import { zipFiles } from "../lib/zip";
import {
  appendJournalEvent,
  computeJournalStats,
  queryJournal,
  readJournalEvents,
  resolveSession,
  type JournalEvent,
  type JournalEventType,
  type JournalTarget,
} from "../lib/journal";

/** Get the active project path or throw (→ onError 500). */
function projectPath(): string {
  const p = getProjectPath();
  if (!p) throw new Error("No project loaded");
  return p;
}

// ─── 操作日志（旁路，写失败不影响业务） ────────────────────────────────────

interface RequestContext {
  session: string;
  isNew: boolean;
  requestId: string;
}

/** 解析会话（头优先、Cookie 次之、缺失则新建），并把会话回写响应头。 */
function ensureSession(c: Context): RequestContext {
  const { session, isNew } = resolveSession(
    c.req.header("x-gen-session"),
    c.req.header("cookie"),
  );
  const requestId = c.req.header("x-request-id")?.trim() || randomUUID();
  c.header("X-Gen-Session", session);
  if (isNew) {
    c.header(
      "Set-Cookie",
      `gen_session=${encodeURIComponent(session)}; Path=/; Max-Age=31536000; SameSite=Lax`,
    );
  }
  return { session, isNew, requestId };
}

interface MutationRecord {
  action: string;
  target?: JournalTarget;
  payload?: Record<string, unknown>;
  before?: unknown;
  after?: unknown;
  durationMs: number;
  ok: boolean;
  error?: string | null;
}

/** 追加一条 mutation 事件；任何异常都吞掉，绝不改变业务响应。 */
function recordMutation(c: Context, ctx: RequestContext, record: MutationRecord): void {
  const project = getProjectPath();
  if (!project) return;
  try {
    appendJournalEvent(project, {
      v: 1,
      id: randomUUID(),
      ts: new Date().toISOString(),
      session: ctx.session,
      actor: "human",
      type: "mutation",
      action: record.action,
      route: new URL(c.req.url).pathname,
      target: record.target,
      payload: record.payload,
      before: record.before ?? null,
      after: record.after ?? null,
      durationMs: Math.max(0, Math.round(record.durationMs)),
      ok: record.ok,
      error: record.error ?? null,
      requestId: ctx.requestId,
    });
  } catch (err) {
    console.warn(
      `[journal] 记录失败（忽略）: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/** `family.ts` 的数据模型人（不是渲染层的 types.Person）。 */
type FamilyPerson = Family["g"][number]["p"][number];

function findPersonInFamily(family: Family, id: string): { generation: number; person: FamilyPerson } | null {
  for (const gen of family.g) {
    const person = gen.p.find((p) => p.id === id);
    if (person) return { generation: gen.n, person };
  }
  return null;
}

interface PersonSnapshot {
  id: string;
  name: string;
  sex: string;
  generation: number;
  rank?: string;
  zi?: string;
  born?: string;
  died?: string;
  note?: string;
  photo?: string;
  marriedTo?: string;
}

/** 只取这个人的相关字段，不把整份 family.toml 写进日志。 */
function personSnapshot(family: Family, id: string): PersonSnapshot | null {
  const hit = findPersonInFamily(family, id);
  if (!hit) return null;
  const p = hit.person;
  const snapshot: PersonSnapshot = {
    id: p.id,
    name: p.name,
    sex: p.sex,
    generation: hit.generation,
  };
  if (p.rank !== undefined) snapshot.rank = p.rank;
  if (p.zi !== undefined) snapshot.zi = p.zi;
  if (p.born !== undefined) snapshot.born = p.born;
  if (p.died !== undefined) snapshot.died = p.died;
  if (p.note !== undefined) snapshot.note = p.note;
  if (p.photo !== undefined) snapshot.photo = p.photo;
  const marriedTo = family.g.find((g) => g.n === hit.generation)?.o?.[id];
  if (marriedTo !== undefined) snapshot.marriedTo = marriedTo;
  return snapshot;
}

/** 字段名层面的 diff（不记录输入文本）。 */
function changedFields(before: PersonSnapshot | null, after: PersonSnapshot | null): string[] {
  if (!before || !after) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed: string[] = [];
  for (const key of keys) {
    const a = (before as unknown as Record<string, unknown>)[key];
    const b = (after as unknown as Record<string, unknown>)[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) changed.push(key);
  }
  return changed;
}

/** 引用某人的关系条数（删人时给日志一个影响面）。 */
function countFamilyRelations(family: Family, id: string): number {
  let count = 0;
  for (const gen of family.g) {
    for (const row of gen.m ?? []) if (row.includes(id)) count++;
    for (const kids of Object.values(gen.c ?? {})) if (kids.includes(id)) count++;
    for (const kids of Object.values(gen.a ?? {})) if (kids.includes(id)) count++;
    if (gen.o?.[id] !== undefined) count++;
  }
  return count;
}

function descriptorId(type: string, parts: Array<string | undefined>): string {
  return [type, ...parts.filter(Boolean)].join(":");
}

type RelationBody = {
  type: string;
  parent?: string;
  child?: string;
  person1?: string;
  person2?: string;
};

/** 关系的最小结构化描述：只放关系类型与两端 id。 */
function relationDescriptor(type: string, body: RelationBody): Record<string, unknown> {
  if (type === "parent_child") {
    return { type, parent: body.parent ?? body.person1, child: body.child ?? body.person2 };
  }
  if (type === "spouse") {
    return { type, husband: body.person1, wife: body.person2 };
  }
  if (type === "adoption") {
    return { type, adopter: body.parent ?? body.person1, child: body.child ?? body.person2 };
  }
  return { type };
}

function relationGeneration(family: Family, type: string, body: RelationBody): number | undefined {
  const anchor =
    type === "parent_child" || type === "adoption"
      ? (body.parent ?? body.person1)
      : body.person1;
  return anchor ? findPersonInFamily(family, anchor)?.generation : undefined;
}

// ─── UI 遥测（只收结构化字段，不收输入文本） ──────────────────────────────

const TELEMETRY_ACTIONS = new Set([
  "page.view",
  "form.open",
  "form.submit",
  "form.cancel",
  "search",
  "filter",
  "relation_flow_start",
  "validation_run",
]);
const TELEMETRY_TYPES = new Set<JournalEventType>(["ui", "validate", "export"]);
const TELEMETRY_PAYLOAD_KEYS = new Set([
  "generation",
  "fieldCount",
  "resultCount",
  "errors",
  "warnings",
  "direction",
  "relationType",
  "stepCount",
]);

function sanitizeTarget(input: unknown): JournalTarget | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const target: JournalTarget = {};
  if (raw.kind === "person" || raw.kind === "relation" || raw.kind === "project") {
    target.kind = raw.kind;
  }
  if (typeof raw.id === "string" && raw.id.trim() !== "" && raw.id.length <= 120) {
    target.id = raw.id.trim();
  }
  if (typeof raw.name === "string" && raw.name.trim() !== "" && raw.name.length <= 120) {
    target.name = raw.name.trim();
  }
  if (
    typeof raw.generation === "number" &&
    Number.isInteger(raw.generation) &&
    raw.generation >= 1 &&
    raw.generation <= 99
  ) {
    target.generation = raw.generation;
  }
  return Object.keys(target).length > 0 ? target : undefined;
}

function sanitizePayload(input: unknown): Record<string, unknown> | undefined {
  if (!input || typeof input !== "object") return undefined;
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!TELEMETRY_PAYLOAD_KEYS.has(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) payload[key] = value;
    else if (typeof value === "boolean") payload[key] = value;
    else if (
      typeof value === "string" &&
      value.length <= 40 &&
      (key === "direction" || key === "relationType")
    ) {
      payload[key] = value;
    }
  }
  return Object.keys(payload).length > 0 ? payload : undefined;
}

/** 路由只留 pathname：查询串里可能有用户输入，不进日志。 */
function sanitizeRoute(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  const q = input.indexOf("?");
  const path = (q >= 0 ? input.slice(0, q) : input).trim();
  if (!path.startsWith("/") || path.length > 200) return undefined;
  return path;
}

function sanitizeTelemetryEvent(raw: unknown, ctx: RequestContext): JournalEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const action = typeof input.action === "string" ? input.action : "";
  if (!TELEMETRY_ACTIONS.has(action)) return null;
  const type =
    typeof input.type === "string" && TELEMETRY_TYPES.has(input.type as JournalEventType)
      ? (input.type as JournalEventType)
      : "ui";
  let ts = new Date().toISOString();
  if (typeof input.ts === "string") {
    const parsed = new Date(input.ts);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() <= Date.now() + 5 * 60 * 1000) {
      ts = parsed.toISOString();
    }
  }
  const durationMs =
    typeof input.durationMs === "number" && Number.isFinite(input.durationMs)
      ? Math.min(Math.max(0, Math.round(input.durationMs)), 60 * 60 * 1000)
      : undefined;
  return {
    v: 1,
    id: randomUUID(),
    ts,
    session: ctx.session,
    actor: "human",
    type,
    action,
    route: sanitizeRoute(input.route),
    target: sanitizeTarget(input.target),
    payload: sanitizePayload(input.payload),
    durationMs,
    ok: input.ok !== false,
    error: null,
    requestId: ctx.requestId,
  };
}

/** Load a fresh Project instance for read endpoints; validation errors are tolerated. */
function currentProject(): Project {
  const project = new Project(projectPath());
  project.load({ tolerateErrors: true });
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

function parseSex(value: unknown): "m" | "f" | null {
  if (value === "m" || value === "male" || value === "男") return "m";
  if (value === "f" || value === "female" || value === "女") return "f";
  return null;
}

function relativeNewPerson(raw: Record<string, unknown>): Omit<NewPerson, "gen"> {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const sex = parseSex(raw.sex ?? raw.gender);
  if (!name) throw new FamilyEditError("Missing person name");
  if (!sex) throw new FamilyEditError("请选择性别");
  const pick = (a: unknown, b: unknown) =>
    typeof a === "string" ? a : typeof b === "string" ? b : undefined;
  const photos = Array.isArray(raw.photos) ? raw.photos : [];
  return {
    name,
    sex,
    rank: pick(raw.rank, raw.birth_order_text),
    zi: pick(raw.zi, raw.courtesy_name),
    born: pick(raw.born, raw.birth_text),
    died: pick(raw.died, raw.death_text),
    note: pick(raw.note, raw.story),
    photo: pick(raw.photo, photos[0]),
    marriedTo: pick(raw.marriedTo, raw.married_to),
  };
}

function draftPerson(raw: Record<string, unknown>): DraftPerson {
  const generation = Number(raw.generation);
  if (!Number.isInteger(generation) || generation < 1) {
    throw new FamilyEditError("世代必须是正整数");
  }
  const base = relativeNewPerson(raw);
  return {
    generation,
    name: base.name,
    sex: base.sex,
    rank: base.rank,
    zi: base.zi,
    born: base.born,
    died: base.died,
    note: base.note,
    photo: base.photo,
  };
}

function draftRelations(rawList: unknown): DraftRelation[] {
  if (!Array.isArray(rawList)) throw new FamilyEditError("relations 必须是数组");
  return rawList.map((raw, index) => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const kind = row.kind;
    const targetRaw = (row.target ?? {}) as Record<string, unknown>;
    const mode = targetRaw.mode;
    if (mode !== "new" && mode !== "existing") {
      throw new FamilyEditError(`第 ${index + 1} 条关系缺少目标方式`);
    }
    if (kind === "parent") {
      if (mode !== "existing") throw new FamilyEditError("父母只能选择已有族人");
      const id = String(targetRaw.id ?? "").trim();
      if (!id) throw new FamilyEditError(`第 ${index + 1} 条关系缺少父母 id`);
      return { kind: "parent", target: { mode: "existing", id } };
    }
    if (kind !== "spouse" && kind !== "child") {
      throw new FamilyEditError(`第 ${index + 1} 条关系类型不支持`);
    }
    const target: RelativeTarget =
      mode === "new"
        ? {
            mode: "new",
            person: relativeNewPerson((targetRaw.person ?? {}) as Record<string, unknown>),
          }
        : { mode: "existing", id: String(targetRaw.id ?? "").trim() };
    if (target.mode === "existing" && !target.id) {
      throw new FamilyEditError(`第 ${index + 1} 条关系缺少已有族人 id`);
    }
    if (kind === "spouse") return { kind: "spouse", target };

    let position: number | undefined;
    if (row.position !== undefined) {
      if (!Number.isInteger(row.position)) {
        throw new FamilyEditError(`第 ${index + 1} 条子女关系的位置必须是整数`);
      }
      position = row.position as number;
    }
    const marriedTo =
      typeof row.marriedTo === "string" ? row.marriedTo : undefined;
    return { kind: "child", target, position, marriedTo };
  });
}

function searchIndex(family: Family) {
  const all = personsOf(family);
  const nameById = new Map(all.map((p) => [p.id, p.name]));
  const parentsOf = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const gen of family.g) {
    for (const [parent, kids] of Object.entries(gen.c ?? {})) {
      for (const kid of kids) push(parentsOf, kid, parent);
    }
    for (const [parent, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) push(parentsOf, kid, parent);
    }
  }
  const spousesOf = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      const [husband, ...wives] = row;
      if (!husband) continue;
      for (const wife of wives) {
        push(spousesOf, husband, wife);
        push(spousesOf, wife, husband);
      }
    }
  }
  return { all, nameById, parentsOf, spousesOf };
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
    const added = new Project(p).addGeneration(num, name, character);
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
        persons = persons.filter((p) => p.generation === genNum);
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

  // ─── GET /api/search ──────────────────────────────────────────────────────
  app.get("/api/search", (c) => {
    const q = (c.req.query("q") ?? "").trim().toLowerCase();
    const genRaw = c.req.query("generation");
    const sexRaw = c.req.query("sex");
    let genFilter: number | undefined;
    if (genRaw !== undefined && genRaw !== "") {
      const n = Number.parseInt(genRaw, 10);
      if (Number.isNaN(n)) return c.json({ error: "Invalid generation" }, 400);
      genFilter = n;
    }
    if (sexRaw !== undefined && sexRaw !== "" && sexRaw !== "m" && sexRaw !== "f") {
      return c.json({ error: "Invalid sex" }, 400);
    }
    // 空 q 只在给了 generation/sex 时返回候选列表（向导切到「已有」时用）。
    if (!q && genRaw === undefined && sexRaw === undefined) return c.json([]);
    const exclude = new Set(
      (c.req.query("exclude") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    const family = loadFamily(projectPath());
    const { all, nameById, parentsOf, spousesOf } = searchIndex(family);
    const scored: Array<{
      p: (typeof all)[number];
      parents: string[];
      spouses: string[];
      score: number;
    }> = [];
    for (const p of all) {
      if (exclude.has(p.id)) continue;
      if (genFilter !== undefined && p.generation !== genFilter) continue;
      if (sexRaw === "m" && p.gender !== "male") continue;
      if (sexRaw === "f" && p.gender !== "female") continue;
      const parents = parentsOf.get(p.id) ?? [];
      const fatherNames = parents.map((id) => nameById.get(id) ?? "");
      const name = p.name.toLowerCase();
      const id = p.id.toLowerCase();
      const zi = (p.courtesy_name ?? "").toLowerCase();
      let score: number | null = null;
      if (!q) score = 9;
      else if (name === q) score = 0;
      else if (name.startsWith(q)) score = 1;
      else if (name.includes(q)) score = 2;
      else if (id.includes(q)) score = 3;
      else if (zi.includes(q)) score = 4;
      else if (fatherNames.some((n) => n.toLowerCase().includes(q))) score = 5;
      if (score === null) continue;
      scored.push({ p, parents, spouses: spousesOf.get(p.id) ?? [], score });
    }
    scored.sort(
      (a, b) =>
        a.score - b.score ||
        (a.p.generation ?? 0) - (b.p.generation ?? 0) ||
        a.p.name.localeCompare(b.p.name),
    );
    return c.json(
      scored.slice(0, 20).map(({ p, parents, spouses }) => ({
        id: p.id,
        name: p.name,
        generation: p.generation,
        gender: p.gender,
        birth_order_text: p.birth_order_text,
        courtesy_name: p.courtesy_name,
        parents: parents.map((id) => ({ id, name: nameById.get(id) ?? id })),
        spouses: spouses.map((id) => ({ id, name: nameById.get(id) ?? id })),
      })),
    );
  });

  // ─── POST /api/persons/draft ─────────────────────────────────────────────
  // 三步向导：dryRun=true 只在内存构建并返回摘要；false 才写一次 family.toml。
  app.post("/api/persons/draft", async (c) => {
    const p = projectPath();
    const ctx = ensureSession(c);
    const started = performance.now();
    const body = await c.req
      .json<{
        person?: Record<string, unknown>;
        relations?: unknown;
        dryRun?: boolean;
      }>()
      .catch(() => null);
    if (!body?.person || typeof body.person !== "object") {
      return c.json({ error: "Missing person" }, 400);
    }

    try {
      const person = draftPerson(body.person);
      const relations = draftRelations(body.relations ?? []);
      const spec: AddPersonWithRelationsSpec = { person, relations };
      const result = addPersonWithRelations(loadFamily(p), spec);
      const dryRun = body.dryRun !== false;

      if (!dryRun && result.errors.length > 0) {
        return c.json(
          { error: result.errors.join("；"), errors: result.errors },
          400,
        );
      }

      if (!dryRun) {
        writeFamily(result.family, join(p, "family.toml"));
        const durationMs = performance.now() - started;
        for (const added of result.addedPersons) {
          recordMutation(c, ctx, {
            action: "person.add",
            target: {
              kind: "person",
              id: added.id,
              name: added.name,
              generation: added.generation,
            },
            payload: { generation: added.generation, fieldCount: 0 },
            before: null,
            after: personSnapshot(result.family, added.id),
            durationMs,
            ok: true,
          });
        }
        for (const rel of result.addedRelations) {
          const relBody: RelationBody =
            rel.relation.type === "spouse"
              ? {
                  type: "spouse",
                  person1: rel.relation.person1,
                  person2: rel.relation.person2,
                }
              : {
                  type: "parent_child",
                  parent: rel.relation.parent,
                  child: rel.relation.child,
                };
          recordMutation(c, ctx, {
            action: "relation.add",
            target: {
              kind: "relation",
              id: descriptorId(relBody.type, [
                relBody.parent ?? relBody.person1,
                relBody.child ?? relBody.person2,
              ]),
              generation: rel.generation,
            },
            payload: { relationType: relBody.type, generation: rel.generation },
            before: null,
            after: relationDescriptor(relBody.type, relBody),
            durationMs,
            ok: true,
          });
        }
      }

      const personView =
        personsOf(result.family).find((x) => x.id === result.personId) ?? null;
      return c.json({
        ok: true,
        dryRun,
        personId: result.personId,
        person: personView,
        addedPersons: result.addedPersons,
        addedRelations: result.addedRelations,
        errors: result.errors,
        warnings: result.warnings,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "写入失败";
      const conflict = /已存在|同一户|另一户|不同的婚配户/.test(message);
      return c.json({ error: message }, conflict ? 409 : 400);
    }
  });

  // ─── POST /api/persons/:id/relatives ──────────────────────────────────────
  app.post("/api/persons/:id/relatives", async (c) => {
    const p = projectPath();
    const anchorId = c.req.param("id");
    const ctx = ensureSession(c);
    const started = performance.now();
    const body = await c.req
      .json<{
        kind?: string;
        target?: { mode?: string; person?: Record<string, unknown>; id?: string };
        position?: number;
      }>()
      .catch(() => null);
    const kind = body?.kind;
    const mode = body?.target?.mode;
    const relationType =
      kind === "parent" || kind === "child"
        ? "parent_child"
        : kind === "spouse"
          ? "spouse"
          : null;
    if (!relationType || !body?.target || (mode !== "new" && mode !== "existing")) {
      return c.json({ error: "Invalid relative request" }, 400);
    }

    try {
      const target: RelativeTarget =
        mode === "new"
          ? { mode: "new", person: relativeNewPerson(body.target.person ?? {}) }
          : { mode: "existing", id: String(body.target.id ?? "").trim() };
      if (target.mode === "existing" && !target.id) {
        throw new FamilyEditError("Missing existing person id");
      }
      const spec: AddRelativeSpec =
        kind === "child"
          ? {
              kind: "child",
              target,
              position:
                typeof body.position === "number" ? body.position : undefined,
            }
          : { kind: kind as "parent" | "spouse", target };

      const result = addRelative(loadFamily(p), anchorId, spec);
      writeFamily(result.family, join(p, "family.toml"));

      const relBody: RelationBody =
        result.relation.type === "spouse"
          ? {
              type: "spouse",
              person1: result.relation.person1,
              person2: result.relation.person2,
            }
          : {
              type: "parent_child",
              parent: result.relation.parent,
              child: result.relation.child,
            };
      const relGen = relationGeneration(result.family, relBody.type, relBody);
      const durationMs = performance.now() - started;

      if (target.mode === "new") {
        const newPerson = target.person;
        const fieldCount = [
          newPerson.rank,
          newPerson.zi,
          newPerson.born,
          newPerson.died,
          newPerson.note,
          newPerson.photo,
          newPerson.marriedTo,
        ].filter((v) => typeof v === "string" && v.trim() !== "").length;
        const gen = findPersonInFamily(result.family, result.personId)?.generation;
        recordMutation(c, ctx, {
          action: "person.add",
          target: {
            kind: "person",
            id: result.personId,
            name: newPerson.name,
            generation: gen,
          },
          payload: { generation: gen, fieldCount },
          before: null,
          after: personSnapshot(result.family, result.personId),
          durationMs,
          ok: true,
        });
      }

      recordMutation(c, ctx, {
        action: "relation.add",
        target: {
          kind: "relation",
          id: descriptorId(relBody.type, [
            relBody.parent ?? relBody.person1,
            relBody.child ?? relBody.person2,
          ]),
          generation: relGen,
        },
        payload: { relationType: relBody.type, generation: relGen },
        before: null,
        after: relationDescriptor(relBody.type, relBody),
        durationMs,
        ok: true,
      });

      const person = personsOf(result.family).find((x) => x.id === result.personId) ?? null;
      return c.json({
        success: true,
        personId: result.personId,
        relation: relBody,
        person,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "写入失败";
      recordMutation(c, ctx, {
        action: "relation.add",
        target: { kind: "relation", id: descriptorId(relationType, []) },
        payload: { relationType },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: message,
      });
      const conflict = /已存在|同一户|另一户|不同的婚配户/.test(message);
      return c.json({ error: message }, conflict ? 409 : 400);
    }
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
      const { stats } = loadProject(p);
      const results = loadIssues(p).map((issue) => ({
        level: 1,
        type: issue.level,
        message: issue.message,
        path: issue.id,
      }));
      const persons = stats.people;
      const relationships = stats.households + stats.children + stats.adopted + stats.marriedOut;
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
    const plugins = [];
    if (format === "html" || format === "both") {
      plugins.push(new HtmlOutputPlugin(reactRenderer, template, p));
    }
    if (format === "pdf" || format === "both") {
      plugins.push(new PdfOutputPlugin(reactRenderer));
    }
    await runOutputPlugins(data, plugins, outputDir);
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

  // ─── POST /api/editor/add ────────────────────────────────────────────────
  // 整代 TOML 回写端点（/api/editor/file、/api/editor/save）在单文件模型下已删除：
  // UI 早已只调用下面的增删人 / 增删关系接口，保留 501 只会留一个用户可达的死入口。
  app.post("/api/editor/add", async (c) => {
    const p = projectPath();
    const ctx = ensureSession(c);
    const started = performance.now();
    const body = await c.req.json<{
      generation: number;
      name: string;
      sex?: "m" | "f";
      gender?: string;
      rank?: string;
      birth_order_text?: string;
      zi?: string;
      courtesy_name?: string;
      born?: string;
      birth_text?: string;
      died?: string;
      death_text?: string;
      note?: string;
      story?: string;
      photo?: string;
      photos?: string[];
      married_to?: string;
    }>();
    if (!body?.name || typeof body.name !== "string") {
      recordMutation(c, ctx, {
        action: "person.add",
        target: { kind: "person", generation: body?.generation },
        payload: { generation: body?.generation },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: "Missing person name",
      });
      return c.json({ error: "Missing person name" }, 400);
    }
    const sex: "m" | "f" =
      body.sex === "m" || body.sex === "f"
        ? body.sex
        : body.gender === "female" || body.gender === "女"
          ? "f"
          : "m";
    const fieldCount = [
      body.rank ?? body.birth_order_text,
      body.zi ?? body.courtesy_name,
      body.born ?? body.birth_text,
      body.died ?? body.death_text,
      body.note ?? body.story,
      body.photo ?? body.photos?.[0],
      body.married_to,
    ].filter((v) => typeof v === "string" && v.trim() !== "").length;
    try {
      const { family, id } = addPerson(loadFamily(p), {
        gen: body.generation,
        name: body.name,
        sex,
        rank: body.rank ?? body.birth_order_text,
        zi: body.zi ?? body.courtesy_name,
        born: body.born ?? body.birth_text,
        died: body.died ?? body.death_text,
        note: body.note ?? body.story,
        // 单文件模型只有一张照片；旧表单一次传多张时取第一张。
        photo: body.photo ?? body.photos?.[0],
        marriedTo: body.married_to,
      });
      writeFamily(family, join(p, "family.toml"));
      recordMutation(c, ctx, {
        action: "person.add",
        target: { kind: "person", id, name: body.name.trim(), generation: body.generation },
        payload: { generation: body.generation, fieldCount },
        before: null,
        after: personSnapshot(family, id),
        durationMs: performance.now() - started,
        ok: true,
      });
      return c.json({ success: true, id });
    } catch (err) {
      const message = err instanceof Error ? err.message : "写入失败";
      recordMutation(c, ctx, {
        action: "person.add",
        target: { kind: "person", name: body.name.trim(), generation: body.generation },
        payload: { generation: body.generation, fieldCount },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: message,
      });
      return c.json({ error: message }, 400);
    }
  });
  // ─── GET /api/persons/:id/delete-info ────────────────────────────────────
  app.get("/api/persons/:id/delete-info", (c) => {
    const project = new Project(projectPath());
    const personId = c.req.param("id");
    const allPersons = project.getAllPersons();
    const target = allPersons.find((pp) => pp.id === personId);
    if (!target) return c.json({ error: `Person not found: ${personId}` }, 404);
    const allRelationships = project.getAllRelationships();
    const personMap = new Map(allPersons.map((pp) => [pp.id, pp]));
    const genOfPerson = new Map<string, number>();
    for (const gen of project.getGenerations()) {
      for (const pp of gen.persons) genOfPerson.set(pp.id, gen.number);
    }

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
      if (genOfPerson.get(pp.id) === 1) continue;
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
    const ctx = ensureSession(c);
    const started = performance.now();
    const personId = c.req.param("id");
    // 兼容旧表单字段名：courtesy_name→zi、birth_order_text→rank、story→note、*_text→born/died
    const body = await c.req.json<{
      name?: string;
      sex?: "m" | "f";
      gender?: string;
      rank?: string;
      birth_order_text?: string;
      zi?: string;
      courtesy_name?: string;
      born?: string;
      birth_text?: string;
      died?: string;
      death_text?: string;
      note?: string;
      story?: string;
      photo?: string;
      married_to?: string;
    }>();
    const sex: "m" | "f" | undefined =
      body.sex === "m" || body.sex === "f"
        ? body.sex
        : body.gender === undefined
          ? undefined
          : body.gender === "female" || body.gender === "女"
            ? "f"
            : "m";
    try {
      const family = loadFamily(p);
      const before = personSnapshot(family, personId);
      const next = updatePerson(family, personId, {
        name: body.name,
        sex,
        rank: body.rank ?? body.birth_order_text,
        zi: body.zi ?? body.courtesy_name,
        born: body.born ?? body.birth_text,
        died: body.died ?? body.death_text,
        note: body.note ?? body.story,
        photo: body.photo,
        marriedTo: body.married_to,
      });
      writeFamily(next, join(p, "family.toml"));
      const after = personSnapshot(next, personId);
      const changed = changedFields(before, after);
      recordMutation(c, ctx, {
        action: "person.update",
        target: {
          kind: "person",
          id: personId,
          name: after?.name ?? before?.name,
          generation: after?.generation ?? before?.generation,
        },
        payload: {
          generation: after?.generation ?? before?.generation,
          changed,
          fieldCount: changed.length,
        },
        before,
        after,
        durationMs: performance.now() - started,
        ok: true,
      });
      return c.json({ success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "写入失败";
      recordMutation(c, ctx, {
        action: "person.update",
        target: { kind: "person", id: personId },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: message,
      });
      if (message.includes("找不到")) return c.json({ error: "Person not found" }, 404);
      return c.json({ error: message }, 400);
    }
  });

  // ─── DELETE /api/persons/:id ─────────────────────────────────────────────
  app.delete("/api/persons/:id", async (c) => {
    const p = projectPath();
    const ctx = ensureSession(c);
    const started = performance.now();
    const personId = c.req.param("id");
    if (c.req.header("X-Confirm-Delete") !== "true") {
      recordMutation(c, ctx, {
        action: "person.delete",
        target: { kind: "person", id: personId },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: "Confirmation header required",
      });
      return c.json({ error: "Confirmation header required" }, 400);
    }
    const family = loadFamily(p);
    const before = personSnapshot(family, personId);
    if (!before) {
      recordMutation(c, ctx, {
        action: "person.delete",
        target: { kind: "person", id: personId },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: "Person not found",
      });
      return c.json({ error: "Person not found" }, 404);
    }
    const relationsRemoved = countFamilyRelations(family, personId);
    // 删人 + 连带清引用（婚配位、子女、出嗣、外嫁）走 family-edit 的纯函数
    writeFamily(removePerson(family, personId), join(p, "family.toml"));
    recordMutation(c, ctx, {
      action: "person.delete",
      target: {
        kind: "person",
        id: before.id,
        name: before.name,
        generation: before.generation,
      },
      payload: { generation: before.generation, relationCount: relationsRemoved },
      before,
      after: null,
      durationMs: performance.now() - started,
      ok: true,
    });
    return c.json({ success: true });
  });
  // ─── POST /api/editor/relation ───────────────────────────────────────────
  app.post("/api/editor/relation", async (c) => {
    const p = projectPath();
    const ctx = ensureSession(c);
    const started = performance.now();
    const body = await c.req.json<RelationBody>();
    try {
      const family = loadFamily(p);
      // 旧客户端把亲子两端也发成 person1/person2；两种字段名都收，避免静默 undefined。
      const parentId = body.parent ?? body.person1;
      const childId = body.child ?? body.person2;
      const next =
        body.type === "spouse"
          ? addRelation(family, { type: "spouse", person1: body.person1!, person2: body.person2! })
          : body.type === "parent_child"
            ? addRelation(family, { type: "parent_child", parent: parentId!, child: childId! })
            : body.type === "adoption"
              ? addRelation(family, { type: "adoption", adopter: parentId!, child: childId! })
              : null;
      if (!next) {
        recordMutation(c, ctx, {
          action: "relation.add",
          target: { kind: "relation", id: descriptorId(body.type || "unknown", []) },
          payload: { relationType: body.type },
          before: null,
          after: null,
          durationMs: performance.now() - started,
          ok: false,
          error: "Unsupported relationship type",
        });
        return c.json({ error: "Unsupported relationship type" }, 400);
      }
      writeFamily(next, join(p, "family.toml"));
      recordMutation(c, ctx, {
        action: "relation.add",
        target: {
          kind: "relation",
          id: descriptorId(body.type, [parentId ?? body.person1, childId ?? body.person2]),
          generation: relationGeneration(family, body.type, body),
        },
        payload: { relationType: body.type, generation: relationGeneration(family, body.type, body) },
        before: null,
        after: relationDescriptor(body.type, body),
        durationMs: performance.now() - started,
        ok: true,
      });
      return c.json({ success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "写入失败";
      recordMutation(c, ctx, {
        action: "relation.add",
        target: { kind: "relation", id: descriptorId(body?.type ?? "unknown", []) },
        payload: { relationType: body?.type },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: message,
      });
      if (message.includes("已存在")) return c.json({ error: message }, 409);
      return c.json({ error: message }, 400);
    }
  });

  // ─── DELETE /api/editor/relation ─────────────────────────────────────────
  app.delete("/api/editor/relation", async (c) => {
    const p = projectPath();
    const ctx = ensureSession(c);
    const started = performance.now();
    const body = await c.req.json<RelationBody>();
    try {
      const family = loadFamily(p);
      const next =
        body.type === "parent_child"
          ? removeRelation(family, { type: "parent_child", parent: body.parent!, child: body.child! })
          : body.type === "spouse"
            ? removeRelation(family, { type: "spouse", person1: body.person1!, person2: body.person2! })
            : null;
      if (!next) {
        recordMutation(c, ctx, {
          action: "relation.remove",
          target: { kind: "relation", id: descriptorId(body.type || "unknown", []) },
          payload: { relationType: body.type },
          before: null,
          after: null,
          durationMs: performance.now() - started,
          ok: false,
          error: "Unsupported relationship type",
        });
        return c.json({ error: "Unsupported relationship type" }, 400);
      }
      writeFamily(next, join(p, "family.toml"));
      const descriptor = relationDescriptor(body.type, body);
      recordMutation(c, ctx, {
        action: "relation.remove",
        target: {
          kind: "relation",
          id: descriptorId(body.type, [body.parent ?? body.person1, body.child ?? body.person2]),
          generation: relationGeneration(family, body.type, body),
        },
        payload: { relationType: body.type },
        before: descriptor,
        after: null,
        durationMs: performance.now() - started,
        ok: true,
      });
      return c.json({ success: true, removed: 1 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "删除失败";
      recordMutation(c, ctx, {
        action: "relation.remove",
        target: { kind: "relation", id: descriptorId(body?.type ?? "unknown", []) },
        payload: { relationType: body?.type },
        before: null,
        after: null,
        durationMs: performance.now() - started,
        ok: false,
        error: message,
      });
      if (message.includes("不存在")) return c.json({ error: "关系未找到" }, 404);
      return c.json({ error: message }, 400);
    }
  });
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

  // ─── POST /api/telemetry ──────────────────────────────────────────────────
  // UI 侧批量上报（page.view / form.* / search / filter / validation_run）。
  // 只保留结构化字段；搜索词等用户输入在服务端落盘前就被丢掉。
  app.post("/api/telemetry", async (c) => {
    const ctx = ensureSession(c);
    const project = getProjectPath();
    const body = await c.req.json<unknown>().catch(() => null);
    const rawEvents = Array.isArray(body)
      ? body
      : body && typeof body === "object" && Array.isArray((body as { events?: unknown[] }).events)
        ? (body as { events: unknown[] }).events
        : [];
    const events = rawEvents
      .slice(0, 100)
      .map((raw) => sanitizeTelemetryEvent(raw, ctx))
      .filter((event): event is JournalEvent => event !== null);
    let recorded = 0;
    if (project) {
      for (const event of events) {
        if (appendJournalEvent(project, event)) recorded++;
      }
    }
    return c.json({ recorded, session: ctx.session });
  });

  // ─── GET /api/journal ─────────────────────────────────────────────────────
  app.get("/api/journal", (c) => {
    ensureSession(c);
    const project = getProjectPath();
    if (!project) return c.json({ total: 0, limit: 100, offset: 0, events: [] });
    const limit = Number.parseInt(c.req.query("limit") ?? "", 10);
    const offset = Number.parseInt(c.req.query("offset") ?? "", 10);
    return c.json(
      queryJournal(readJournalEvents(project), {
        session: c.req.query("session") || undefined,
        type: c.req.query("type") || undefined,
        action: c.req.query("action") || undefined,
        date: c.req.query("date") || undefined,
        limit: Number.isNaN(limit) ? undefined : limit,
        offset: Number.isNaN(offset) ? undefined : offset,
      }),
    );
  });

  // ─── GET /api/journal/sessions ────────────────────────────────────────────
  app.get("/api/journal/sessions", (c) => {
    ensureSession(c);
    const project = getProjectPath();
    if (!project) return c.json({ sessions: [] });
    const stats = computeJournalStats(readJournalEvents(project));
    return c.json({ sessions: stats.sessions });
  });

  // ─── GET /api/journal/stats ───────────────────────────────────────────────
  app.get("/api/journal/stats", (c) => {
    ensureSession(c);
    const project = getProjectPath();
    if (!project) return c.json(computeJournalStats([]));
    return c.json(computeJournalStats(readJournalEvents(project)));
  });
}
