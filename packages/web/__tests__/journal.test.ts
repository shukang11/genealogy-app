import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import {
  computeJournalStats,
  journalFileFor,
  parseJournalLines,
  queryJournal,
  readJournalEvents,
  resolveSession,
  type JournalEvent,
} from "../src/lib/journal";

/**
 * 操作日志：解析/统计纯函数 + 真实端点落盘 + 遥测脱敏。
 *
 * 这些都是旁路能力，最要紧的两条纪律：
 *   1. 写日志失败不能让业务请求失败；
 *   2. 搜索词等用户输入不进日志。
 */

let dir: string;
let projectDir: string;

function seedFamily(): Family {
  return {
    name: "日志夹具",
    g: [
      {
        n: 1,
        name: "第一世",
        p: [
          { id: "1-guangzu", name: "光祖", sex: "m" },
          { id: "1-zhoushi", name: "周氏", sex: "f" },
        ],
        m: [["1-guangzu", "1-zhoushi"]],
      },
      {
        n: 2,
        name: "第二世",
        p: [{ id: "2-wensheng", name: "文昇", sex: "m" }],
      },
    ],
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-journal-"));
  projectDir = join(dir, "project");
  mkdirSync(projectDir, { recursive: true });
  writeFamily(seedFamily(), join(projectDir, "family.toml"));
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function event(overrides: Partial<JournalEvent> & Pick<JournalEvent, "action">): JournalEvent {
  return {
    v: 1,
    id: overrides.id ?? `ev-${Math.random().toString(36).slice(2, 10)}`,
    ts: overrides.ts ?? "2026-12-05T02:00:00.000Z",
    session: overrides.session ?? "sess-a",
    actor: "human",
    type: "mutation",
    ok: true,
    error: null,
    ...overrides,
  };
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function put(path: string, body: unknown): Promise<Response> {
  return app.request(path, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function del(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return app.request(path, {
    method: "DELETE",
    headers: { "content-type": "application/json", "X-Confirm-Delete": "true", ...headers },
    body: JSON.stringify(body),
  });
}

describe("parseJournalLines", () => {
  test("跳过空行、坏 JSON 和结构不符的行", () => {
    const good = event({ action: "person.add" });
    const badVersion = { ...good, id: "bad-version", v: 2 };
    const text = [
      "",
      JSON.stringify(good),
      "{not json",
      JSON.stringify(badVersion),
      JSON.stringify({ hello: "world" }),
      "",
    ].join("\n");
    const parsed = parseJournalLines(text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].action).toBe("person.add");
  });

  test("BOM 不影响第一行解析", () => {
    const good = event({ action: "page.view", type: "ui" });
    const parsed = parseJournalLines(`\uFEFF${JSON.stringify(good)}\n`);
    expect(parsed).toHaveLength(1);
  });
});

describe("computeJournalStats", () => {
  test("计数、成功率、耗时、会话、效率指标与世代统计", () => {
    const t0 = Date.parse("2026-12-05T02:00:00.000Z");
    const s1 = "sess-one";
    const s2 = "sess-two";
    const events: JournalEvent[] = [
      event({
        id: "e1", ts: iso(t0), session: s1, action: "person.add", durationMs: 50,
        target: { kind: "person", id: "2-wensheng", name: "文昇", generation: 2 },
      }),
      event({ id: "e2", ts: iso(t0 + 10_000), session: s1, type: "ui", action: "form.open" }),
      event({ id: "e3", ts: iso(t0 + 20_000), session: s1, type: "ui", action: "form.submit" }),
      event({
        id: "e4", ts: iso(t0 + 30_000), session: s1, action: "relation.add", durationMs: 30,
        target: { kind: "relation", id: "parent_child:1-guangzu:2-wensheng", generation: 1 },
      }),
      event({ id: "e5", ts: iso(t0 + 40_000), session: s1, type: "ui", action: "form.open" }),
      event({ id: "e6", ts: iso(t0 + 45_000), session: s1, type: "ui", action: "form.cancel" }),
      event({
        id: "e7", ts: iso(t0 + 50_000), session: s1, type: "validate", action: "validation_run",
        ok: false, error: "缺父",
      }),
      event({
        id: "e8", ts: iso(t0 + 3_600_000), session: s2, action: "person.add", durationMs: 100,
        target: { kind: "person", id: "1-guangzu", generation: 1 },
      }),
      event({
        id: "e9", ts: iso(t0 + 3_605_000), session: s2, action: "relation.add", durationMs: 20,
        target: { kind: "relation", id: "spouse:1-guangzu:1-zhoushi", generation: 1 },
      }),
    ];

    const stats = computeJournalStats(events, new Date(t0 + 3_600_000));
    expect(stats.total).toBe(9);
    expect(stats.ok).toBe(8);
    expect(stats.failed).toBe(1);
    expect(stats.successRate).toBeCloseTo(8 / 9, 5);
    expect(stats.today).toBe(9);
    expect(stats.byType.find((t) => t.type === "mutation")?.count).toBe(4);
    expect(stats.byAction.find((a) => a.action === "person.add")?.count).toBe(2);

    const personAdd = stats.mutationDurations.find((d) => d.action === "person.add");
    expect(personAdd).toMatchObject({ count: 2, medianMs: 75, maxMs: 100 });
    const relationAdd = stats.mutationDurations.find((d) => d.action === "relation.add");
    expect(relationAdd).toMatchObject({ count: 2, medianMs: 25, maxMs: 30 });

    expect(stats.sessions).toHaveLength(2);
    const one = stats.sessions.find((s) => s.session === s1)!;
    expect(one.events).toBe(7);
    expect(one.editedPersons).toBe(1);
    expect(one.addedPersons).toBe(1);
    expect(one.relationAdds).toBe(1);
    expect(one.validations).toBe(1);
    expect(one.failures).toBe(1);

    expect(stats.efficiency.personAddToRelationMs).toEqual({ median: 17_500, p90: 27_500, count: 2 });
    expect(stats.efficiency.relationsPerPersonAdd).toBe(1);
    expect(stats.efficiency.formOpenToSubmitMs).toEqual({ median: 10_000, count: 1 });
    expect(stats.efficiency.formCancelRate).toBe(0.5);
    expect(stats.efficiency.validationRuns).toBe(1);
    expect(stats.efficiency.validationFailures).toBe(1);

    expect(stats.generations).toEqual([
      { generation: 1, edits: 1, persons: 1 },
      { generation: 2, edits: 1, persons: 1 },
    ]);
    expect(stats.recentErrors).toHaveLength(1);
    expect(stats.recentErrors[0].error).toBe("缺父");
  });

  test("空日志返回零值而不是崩掉", () => {
    const stats = computeJournalStats([]);
    expect(stats.total).toBe(0);
    expect(stats.successRate).toBe(0);
    expect(stats.sessions).toEqual([]);
    expect(stats.efficiency.relationsPerPersonAdd).toBe(0);
  });
});

describe("queryJournal", () => {
  test("按会话/动作过滤并分页，默认时间倒序", () => {
    const t0 = Date.parse("2026-12-05T02:00:00.000Z");
    const events: JournalEvent[] = [
      event({ id: "a", ts: iso(t0), session: "s1", action: "person.add" }),
      event({ id: "b", ts: iso(t0 + 1000), session: "s1", action: "relation.add" }),
      event({ id: "c", ts: iso(t0 + 2000), session: "s2", action: "person.add" }),
    ];
    const page = queryJournal(events, { session: "s1", limit: 1 });
    expect(page.total).toBe(2);
    expect(page.events).toHaveLength(1);
    expect(page.events[0].id).toBe("b");

    const byAction = queryJournal(events, { action: "person.add" });
    expect(byAction.total).toBe(2);
    expect(byAction.events.map((e) => e.id)).toEqual(["c", "a"]);
  });
});

describe("resolveSession", () => {
  test("优先用请求头，其次 Cookie，缺失时新建", () => {
    expect(resolveSession("header-session", "gen_session=cookie-session")).toEqual({
      session: "header-session",
      isNew: false,
    });
    expect(resolveSession(undefined, "gen_session=cookie-session")).toEqual({
      session: "cookie-session",
      isNew: false,
    });
    const created = resolveSession(undefined, undefined);
    expect(created.isNew).toBe(true);
    expect(created.session.length).toBeGreaterThan(10);
  });
});

describe("mutation 落盘", () => {
  test("加人成功后追加一行，带会话、目标与 after 快照", async () => {
    const res = await post(
      "/api/editor/add",
      { generation: 2, name: "文昭", sex: "m", zi: "明甫" },
      { "x-gen-session": "sess-test-123" },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Gen-Session")).toBe("sess-test-123");
    const { id } = (await res.json()) as { id: string };

    const events = readJournalEvents(projectDir);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "mutation",
      action: "person.add",
      session: "sess-test-123",
      ok: true,
    });
    expect(events[0].after).toMatchObject({ id, name: "文昭", generation: 2, zi: "明甫" });
    expect(journalFileFor(projectDir)).toContain("journal-");
  });

  test("改人记录 before → after 与变更字段名", async () => {
    const res = await put("/api/persons/1-guangzu", { zi: "德明" });
    expect(res.status).toBe(200);
    const [entry] = readJournalEvents(projectDir);
    expect(entry.action).toBe("person.update");
    expect((entry.before as Record<string, unknown>).zi).toBeUndefined();
    expect((entry.after as Record<string, unknown>).zi).toBe("德明");
    expect((entry.payload as { changed: string[] }).changed).toContain("zi");
  });

  test("删人记录 before 快照与关系影响数", async () => {
    const res = await del("/api/persons/1-zhoushi", {});
    expect(res.status).toBe(200);
    const [entry] = readJournalEvents(projectDir);
    expect(entry.action).toBe("person.delete");
    expect(entry.before).toMatchObject({ id: "1-zhoushi", name: "周氏" });
    expect(entry.after).toBeNull();
    expect((entry.payload as { relationCount: number }).relationCount).toBeGreaterThan(0);
  });

  test("加关系 / 删关系各记一条，失败也记", async () => {
    const add = await post("/api/editor/relation", {
      type: "parent_child",
      parent: "1-guangzu",
      child: "2-wensheng",
    });
    expect(add.status).toBe(200);
    const remove = await del("/api/editor/relation", {
      type: "parent_child",
      parent: "1-guangzu",
      child: "2-wensheng",
    });
    expect(remove.status).toBe(200);

    // 不存在的亲子关系：404，也要落一条失败事件
    const fail = await del("/api/editor/relation", {
      type: "parent_child",
      parent: "1-guangzu",
      child: "2-wensheng",
    });
    expect(fail.status).toBe(404);

    const actions = readJournalEvents(projectDir).map((e) => `${e.action}:${e.ok}`);
    expect(actions).toEqual([
      "relation.add:true",
      "relation.remove:true",
      "relation.remove:false",
    ]);
  });
});

describe("日志写失败不影响业务", () => {
  test("data 是文件时加人仍返回 200 且数据落盘", async () => {
    // 用文件占住 data 路径，让 mkdirSync(data/logs) 失败
    writeFileSync(join(projectDir, "data"), "blocked");
    const res = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m" });
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    expect(readJournalEvents(projectDir)).toEqual([]);

    // 业务数据仍然写进去了
    const raw = await Bun.file(join(projectDir, "family.toml")).text();
    expect(raw).toContain("文昇");
    expect(raw).toContain(id);
  });
});

describe("POST /api/telemetry", () => {
  test("只留白名单字段：路由去掉查询串，搜索词被丢掉", async () => {
    const res = await post(
      "/api/telemetry",
      {
        events: [
          {
            type: "ui",
            action: "search",
            route: "/persons?q=秘密",
            payload: { resultCount: 3, query: "秘密" },
            target: { kind: "person", id: "2-wensheng", name: "文昇", generation: 2 },
            ts: "2026-12-05T02:00:00.000Z",
          },
          { action: "not-allowed" },
        ],
      },
      { "x-gen-session": "sess-telemetry" },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { recorded: number; session: string };
    expect(body.recorded).toBe(1);
    expect(body.session).toBe("sess-telemetry");

    const [entry] = readJournalEvents(projectDir);
    expect(entry.action).toBe("search");
    expect(entry.type).toBe("ui");
    expect(entry.session).toBe("sess-telemetry");
    expect(entry.route).toBe("/persons");
    expect(entry.payload).toEqual({ resultCount: 3 });
    expect(entry.target).toEqual({ kind: "person", id: "2-wensheng", name: "文昇", generation: 2 });
  });

  test("无项目时返回 200、recorded=0（不能 500）", async () => {
    setProjectPath(null);
    const res = await post("/api/telemetry", { events: [{ action: "page.view" }] });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { recorded: number }).recorded).toBe(0);
  });
});

describe("GET /api/journal*", () => {
  test("journal 过滤、sessions、stats 都可用", async () => {
    await post("/api/editor/add", { generation: 2, name: "文昭", sex: "m" }, { "x-gen-session": "sess-api" });
    await post("/api/telemetry", { events: [{ action: "page.view", route: "/editor" }] }, { "x-gen-session": "sess-api" });

    const journal = await app.request("/api/journal?action=person.add");
    expect(journal.status).toBe(200);
    const page = (await journal.json()) as { total: number; events: JournalEvent[] };
    expect(page.total).toBe(1);
    expect(page.events[0].action).toBe("person.add");

    const sessions = await app.request("/api/journal/sessions");
    expect(sessions.status).toBe(200);
    const sessionBody = (await sessions.json()) as { sessions: Array<{ session: string }> };
    expect(sessionBody.sessions).toHaveLength(1);
    expect(sessionBody.sessions[0].session).toBe("sess-api");

    const stats = await app.request("/api/journal/stats");
    expect(stats.status).toBe(200);
    const statsBody = (await stats.json()) as { total: number };
    expect(statsBody.total).toBe(2);
  });
});
