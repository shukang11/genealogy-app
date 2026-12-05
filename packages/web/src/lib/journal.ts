/**
 * 维护台本地操作日志（append-only JSONL）与统计。
 *
 * 日志落在**项目目录**：`<project>/data/logs/journal-YYYYMMDD.jsonl`。
 * 只记结构化事实（人名、id、字段名、前后值、关系类型、耗时、成败），
 * 不记照片二进制、不记整份 `family.toml`、不记任何密钥。
 *
 * 写入失败一律吞掉（`console.warn`）：日志是旁路，不能影响业务请求。
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export type JournalEventType = "mutation" | "ui" | "validate" | "export";
export type JournalActor = "human" | "agent";

export interface JournalTarget {
  kind?: "person" | "relation" | "project";
  id?: string;
  name?: string;
  generation?: number;
}

export interface JournalEvent {
  v: 1;
  id: string;
  ts: string;
  session: string;
  actor: JournalActor;
  type: JournalEventType;
  action: string;
  route?: string;
  target?: JournalTarget;
  payload?: Record<string, unknown>;
  before?: unknown;
  after?: unknown;
  durationMs?: number;
  ok: boolean;
  error?: string | null;
  requestId?: string;
}

const EVENT_TYPES = new Set<JournalEventType>(["mutation", "ui", "validate", "export"]);
const ACTORS = new Set<JournalActor>(["human", "agent"]);

/** 日志目录（项目内的 `data/logs`）。 */
export function journalDir(projectPath: string): string {
  return join(projectPath, "data", "logs");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 本地日期 → `YYYYMMDD`（与用户看到的「今天」一致）。 */
export function journalDateStamp(date = new Date()): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

/** 某天的日志文件绝对路径。 */
export function journalFileFor(projectPath: string, date = new Date()): string {
  return join(journalDir(projectPath), `journal-${journalDateStamp(date)}.jsonl`);
}

/** 全部日志文件（按文件名升序，即按日期升序）。 */
export function journalFiles(projectPath: string): string[] {
  const dir = journalDir(projectPath);
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir)
      .filter((name: string) => /^journal-\d{8}\.jsonl$/.test(name))
      .sort()
      .map((name: string) => join(dir, name));
  } catch {
    return [];
  }
}

/**
 * 追加一行日志。任何失败都只 `console.warn`，绝不向上抛。
 * 返回是否写入成功，供测试与调用方判断（业务逻辑不应依赖它）。
 */
export function appendJournalEvent(projectPath: string, event: JournalEvent): boolean {
  try {
    mkdirSync(journalDir(projectPath), { recursive: true });
    appendFileSync(journalFileFor(projectPath), `${JSON.stringify(event)}\n`, "utf8");
    return true;
  } catch (err) {
    console.warn(
      `[journal] 写入失败（忽略）: ${err instanceof Error ? err.message : String(err)}`,
    );
    return false;
  }
}

/** 判断一行 JSON 是否是合法事件；坏行直接丢弃，不让统计崩掉。 */
export function isJournalEvent(value: unknown): value is JournalEvent {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return (
    e.v === 1 &&
    typeof e.id === "string" &&
    typeof e.ts === "string" &&
    typeof e.session === "string" &&
    typeof e.action === "string" &&
    typeof e.ok === "boolean" &&
    typeof e.type === "string" &&
    EVENT_TYPES.has(e.type as JournalEventType) &&
    typeof e.actor === "string" &&
    ACTORS.has(e.actor as JournalActor)
  );
}

/**
 * 纯函数：把一段 JSONL 文本解析成事件数组。
 * 跳过空行、坏 JSON、结构不符的行。
 */
export function parseJournalLines(text: string): JournalEvent[] {
  const events: JournalEvent[] = [];
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (const line of body.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    try {
      const parsed = JSON.parse(line);
      if (isJournalEvent(parsed)) events.push(parsed);
    } catch {
      // 坏行不影响其它行
    }
  }
  return events;
}

/** 从磁盘读全部事件，按时间升序（同一时刻按 id 稳定排序）。 */
export function readJournalEvents(projectPath: string): JournalEvent[] {
  const events: JournalEvent[] = [];
  for (const file of journalFiles(projectPath)) {
    try {
      events.push(...parseJournalLines(readFileSync(file, "utf8")));
    } catch {
      // 单个文件读失败不影响其它文件
    }
  }
  return events.sort((a, b) => a.ts.localeCompare(b.ts) || a.id.localeCompare(b.id));
}

// ── 会话 ───────────────────────────────────────────────────────────────────

/** 解析 Cookie 头里的单个键（值做 URL 解码）。 */
export function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

const SESSION_RE = /^[A-Za-z0-9_-]{6,128}$/;

/** 客户端给的会话 id 合法就沿用，否则生成新的。 */
export function resolveSession(
  headerValue: string | undefined,
  cookieHeader: string | undefined,
): { session: string; isNew: boolean } {
  const fromHeader = headerValue?.trim();
  if (fromHeader && SESSION_RE.test(fromHeader)) return { session: fromHeader, isNew: false };
  const fromCookie = parseCookie(cookieHeader, "gen_session");
  if (fromCookie && SESSION_RE.test(fromCookie)) return { session: fromCookie, isNew: false };
  return { session: randomUUID(), isNew: true };
}

// ── 统计 ───────────────────────────────────────────────────────────────────

export interface SessionStats {
  session: string;
  start: string;
  end: string;
  durationMs: number;
  events: number;
  editedPersons: number;
  addedPersons: number;
  relationAdds: number;
  validations: number;
  failures: number;
}

export interface DurationStat {
  action: string;
  count: number;
  medianMs: number;
  maxMs: number;
}

export interface JournalStats {
  total: number;
  ok: number;
  failed: number;
  successRate: number;
  today: number;
  byDay: Array<{ day: string; count: number }>;
  byAction: Array<{ action: string; count: number }>;
  byType: Array<{ type: string; count: number }>;
  recentErrors: Array<{
    id: string;
    ts: string;
    session: string;
    action: string;
    error: string | null;
  }>;
  mutationDurations: DurationStat[];
  sessions: SessionStats[];
  efficiency: {
    personAddToRelationMs: { median: number; p90: number; count: number };
    relationsPerPersonAdd: number;
    formOpenToSubmitMs: { median: number; count: number };
    formCancelRate: number;
    formSubmits: number;
    formCancels: number;
    personAdds: number;
    relationAdds: number;
    validationRuns: number;
    validationFailures: number;
  };
  generations: Array<{ generation: number; edits: number; persons: number }>;
}

function round(n: number): number {
  return Math.round(n);
}

function quantile(sortedValues: number[], q: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const pos = (sortedValues.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sortedValues[Math.min(base + 1, sortedValues.length - 1)];
  return round(sortedValues[base] + (next - sortedValues[base]) * rest);
}

/** 中位数；空数组返回 0。 */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return quantile(sorted, 0.5);
}

/** p90；空数组返回 0。 */
export function percentile90(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return quantile(sorted, 0.9);
}

/** 本地日（YYYY-MM-DD），按用户时区而非 UTC。 */
export function localDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function counterOf<T extends string>(items: T[]): Map<T, number> {
  const map = new Map<T, number>();
  for (const item of items) map.set(item, (map.get(item) ?? 0) + 1);
  return map;
}

function sortedCounts<T extends string>(map: Map<T, number>): Array<{ key: T; count: number }> {
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

const PERSON_ACTIONS = new Set(["person.add", "person.update", "person.delete"]);

/**
 * 纯函数：把事件数组算成页面与 API 需要的全部统计。
 *
 * 口径（写进 note，改的时候一起改）：
 * - 成功率 = ok 事件 / 总事件；
 * - 加人→挂关系间隔：每条 `person.add` 往后找同会话第一条 `relation.add`；
 * - 打开表单→提交：同会话内 `form.submit` 向前找最近的 `form.open`；
 * - 取消率 = `form.cancel` / (`form.cancel` + `form.submit`)；
 * - 世代编辑：只看人的增删改（`target.generation`），关系不算进世代。
 */
export function computeJournalStats(events: JournalEvent[], now = new Date()): JournalStats {
  const total = events.length;
  const ok = events.filter((e) => e.ok).length;
  const failed = total - ok;
  const todayKey = localDay(now.toISOString());

  const byDayMap = counterOf(events.map((e) => localDay(e.ts)));
  const byDay = [...byDayMap.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const byAction = sortedCounts(counterOf(events.map((e) => e.action))).map(({ key, count }) => ({
    action: key,
    count,
  }));
  const byType = sortedCounts(counterOf(events.map((e) => e.type))).map(({ key, count }) => ({
    type: key,
    count,
  }));

  const recentErrors = events
    .filter((e) => !e.ok)
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, 20)
    .map((e) => ({
      id: e.id,
      ts: e.ts,
      session: e.session,
      action: e.action,
      error: e.error ?? null,
    }));

  // mutation 耗时：按 action 分组，中位数 + 最大值
  const durationGroups = new Map<string, number[]>();
  for (const e of events) {
    if (e.type !== "mutation" || typeof e.durationMs !== "number") continue;
    const list = durationGroups.get(e.action);
    if (list) list.push(e.durationMs);
    else durationGroups.set(e.action, [e.durationMs]);
  }
  const mutationDurations: DurationStat[] = [...durationGroups.entries()]
    .map(([action, values]) => ({
      action,
      count: values.length,
      medianMs: median(values),
      maxMs: Math.max(...values),
    }))
    .sort((a, b) => b.count - a.count || a.action.localeCompare(b.action));

  // 会话
  const sessionGroups = new Map<string, JournalEvent[]>();
  for (const e of events) {
    const list = sessionGroups.get(e.session);
    if (list) list.push(e);
    else sessionGroups.set(e.session, [e]);
  }
  const sessions: SessionStats[] = [...sessionGroups.entries()]
    .map(([session, list]) => {
      const sorted = [...list].sort((a, b) => a.ts.localeCompare(b.ts));
      const start = sorted[0].ts;
      const end = sorted[sorted.length - 1].ts;
      const personIds = new Set<string>();
      for (const e of sorted) {
        if (!PERSON_ACTIONS.has(e.action) || e.target?.kind !== "person") continue;
        if (e.target.id) personIds.add(e.target.id);
      }
      return {
        session,
        start,
        end,
        durationMs: Math.max(0, new Date(end).getTime() - new Date(start).getTime()),
        events: sorted.length,
        editedPersons: personIds.size,
        addedPersons: sorted.filter((e) => e.ok && e.action === "person.add").length,
        relationAdds: sorted.filter((e) => e.ok && e.action === "relation.add").length,
        validations: sorted.filter((e) => e.action === "validation_run").length,
        failures: sorted.filter((e) => !e.ok).length,
      };
    })
    .sort((a, b) => b.start.localeCompare(a.start));

  // 效率指标
  const personAddToRelationGaps: number[] = [];
  const formOpenToSubmitGaps: number[] = [];
  for (const list of sessionGroups.values()) {
    const sorted = [...list].sort((a, b) => a.ts.localeCompare(b.ts));
    for (let i = 0; i < sorted.length; i++) {
      const add = sorted[i];
      if (!(add.ok && add.action === "person.add")) continue;
      const addTs = new Date(add.ts).getTime();
      const rel = sorted.find(
        (e, j) => j > i && e.ok && e.action === "relation.add" && new Date(e.ts).getTime() >= addTs,
      );
      if (rel) personAddToRelationGaps.push(new Date(rel.ts).getTime() - addTs);
    }

    let lastOpen: number | null = null;
    for (const e of sorted) {
      if (e.action === "form.open") {
        lastOpen = new Date(e.ts).getTime();
      } else if (e.action === "form.submit" && lastOpen !== null) {
        const gap = new Date(e.ts).getTime() - lastOpen;
        if (gap >= 0) formOpenToSubmitGaps.push(gap);
        lastOpen = null;
      }
    }
  }

  const personAdds = events.filter((e) => e.ok && e.action === "person.add").length;
  const relationAdds = events.filter((e) => e.ok && e.action === "relation.add").length;
  const formSubmits = events.filter((e) => e.action === "form.submit").length;
  const formCancels = events.filter((e) => e.action === "form.cancel").length;
  const validationRuns = events.filter((e) => e.action === "validation_run").length;
  const validationFailures = events.filter(
    (e) => e.action === "validation_run" && !e.ok,
  ).length;

  // 按世代统计人的编辑次数与人数
  const genEdits = new Map<number, number>();
  const genPersons = new Map<number, Set<string>>();
  for (const e of events) {
    if (!PERSON_ACTIONS.has(e.action)) continue;
    const gen = e.target?.generation;
    if (typeof gen !== "number" || !Number.isFinite(gen)) continue;
    genEdits.set(gen, (genEdits.get(gen) ?? 0) + 1);
    const set = genPersons.get(gen) ?? new Set<string>();
    if (e.target?.id) set.add(e.target.id);
    genPersons.set(gen, set);
  }
  const generations = [...genEdits.entries()]
    .map(([generation, edits]) => ({
      generation,
      edits,
      persons: genPersons.get(generation)?.size ?? 0,
    }))
    .sort((a, b) => a.generation - b.generation);

  return {
    total,
    ok,
    failed,
    successRate: total === 0 ? 0 : ok / total,
    today: byDayMap.get(todayKey) ?? 0,
    byDay,
    byAction,
    byType,
    recentErrors,
    mutationDurations,
    sessions,
    efficiency: {
      personAddToRelationMs: {
        median: median(personAddToRelationGaps),
        p90: percentile90(personAddToRelationGaps),
        count: personAddToRelationGaps.length,
      },
      relationsPerPersonAdd: personAdds === 0 ? 0 : relationAdds / personAdds,
      formOpenToSubmitMs: {
        median: median(formOpenToSubmitGaps),
        count: formOpenToSubmitGaps.length,
      },
      formCancelRate: formSubmits + formCancels === 0 ? 0 : formCancels / (formSubmits + formCancels),
      formSubmits,
      formCancels,
      personAdds,
      relationAdds,
      validationRuns,
      validationFailures,
    },
    generations,
  };
}

export interface JournalQuery {
  session?: string;
  type?: string;
  action?: string;
  date?: string;
  limit?: number;
  offset?: number;
}

/** 过滤 + 分页（默认时间倒序，适合时间线）。 */
export function queryJournal(
  events: JournalEvent[],
  query: JournalQuery,
): { total: number; limit: number; offset: number; events: JournalEvent[] } {
  const limit = Math.min(Math.max(query.limit ?? 100, 1), 500);
  const offset = Math.max(query.offset ?? 0, 0);
  const filtered = events
    .filter((e) => (query.session ? e.session === query.session : true))
    .filter((e) => (query.type ? e.type === query.type : true))
    .filter((e) => (query.action ? e.action === query.action : true))
    .filter((e) => (query.date ? localDay(e.ts) === query.date : true))
    .sort((a, b) => b.ts.localeCompare(a.ts) || b.id.localeCompare(a.id));
  return {
    total: filtered.length,
    limit,
    offset,
    events: filtered.slice(offset, offset + limit),
  };
}
