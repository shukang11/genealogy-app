import { afterEach, describe, test, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { appendJournalEvent, type JournalEvent } from "../src/lib/journal";

/** `/activity` 的 SSR 与回放参数测试。 */

let cleanups: string[] = [];

function setupProject(withLogs: boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "genealogy-activity-"));
  cleanups.push(dir);
  const projectDir = join(dir, "project");
  mkdirSync(projectDir, { recursive: true });
  const family: Family = {
    name: "活动夹具",
    g: [
      {
        n: 1,
        name: "第一世",
        p: [{ id: "1-guangzu", name: "光祖", sex: "m" }],
      },
      { n: 2, name: "第二世", p: [] },
    ],
  };
  writeFamily(family, join(projectDir, "family.toml"));
  setProjectPath(projectDir);

  if (withLogs) {
    const t0 = Date.parse("2026-12-05T02:00:00.000Z");
    const events: JournalEvent[] = [
      {
        v: 1,
        id: "ev-1",
        ts: new Date(t0).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "mutation",
        action: "person.add",
        target: { kind: "person", id: "2-wenzhao", name: "文昭", generation: 2 },
        before: null,
        after: { id: "2-wenzhao", name: "文昭", sex: "m", generation: 2, zi: "明甫" },
        durationMs: 40,
        ok: true,
        error: null,
      },
      {
        v: 1,
        id: "ev-2",
        ts: new Date(t0 + 5_000).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "mutation",
        action: "relation.add",
        target: { kind: "relation", id: "parent_child:1-guangzu:2-wenzhao", generation: 1 },
        before: null,
        after: { type: "parent_child", parent: "1-guangzu", child: "2-wenzhao" },
        durationMs: 20,
        ok: true,
        error: null,
      },
      {
        v: 1,
        id: "ev-3",
        ts: new Date(t0 + 6_000).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "ui",
        action: "form.open",
        route: "/editor",
        ok: true,
      },
      {
        v: 1,
        id: "ev-4",
        ts: new Date(t0 + 12_000).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "ui",
        action: "form.submit",
        route: "/editor",
        ok: true,
      },
      {
        v: 1,
        id: "ev-5",
        ts: new Date(t0 + 20_000).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "mutation",
        action: "person.update",
        target: { kind: "person", id: "1-guangzu", name: "光祖", generation: 1 },
        before: { id: "1-guangzu", name: "光祖", zi: null },
        after: { id: "1-guangzu", name: "光祖", zi: "德明" },
        durationMs: 12,
        ok: true,
        error: null,
      },
      {
        v: 1,
        id: "ev-6",
        ts: new Date(t0 + 30_000).toISOString(),
        session: "sess-replay",
        actor: "human",
        type: "validate",
        action: "validation_run",
        before: null,
        after: null,
        ok: false,
        error: "缺父",
      },
    ];
    for (const event of events) appendJournalEvent(projectDir, event);
  }
  return projectDir;
}

afterEach(() => {
  setProjectPath(null);
  for (const dir of cleanups) rmSync(dir, { recursive: true, force: true });
  cleanups = [];
});

describe("/activity SSR", () => {
  test("没有项目时给出加载提示（200）", async () => {
    const res = await app.request("/activity");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("请先加载项目后查看活动记录");
  });

  test("空日志给出「还没有操作记录」空态", async () => {
    setupProject(false);
    const res = await app.request("/activity");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("还没有操作记录，去 /editor 试一下");
    expect(html).toContain('href="/editor"');
  });

  test("渲染总览、会话列表与时间线", async () => {
    setupProject(true);
    const res = await app.request("/activity");
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain("总操作数");
    expect(html).toContain("今日操作");
    expect(html).toContain("平均加人耗时");
    expect(html).toContain("加人后挂关系中位间隔");
    expect(html).toContain("表单取消率");
    expect(html).toContain("会话");
    expect(html).toContain("时间线");
    expect(html).toContain('href="/activity?session=sess-replay"');
    expect(html).toContain("person.add");
    expect(html).toContain("文昭");
    // 成功/失败率与校验失败都应有展示
    expect(html).toContain("校验失败 1 次");
  });

  test("?session= 渲染回放控件、步骤卡片与会话统计", async () => {
    setupProject(true);
    const res = await app.request("/activity?session=sess-replay");
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain("会话回放");
    expect(html).toContain('id="replay-prev"');
    expect(html).toContain('id="replay-next"');
    expect(html).toContain('id="replay-play"');
    expect(html).toContain("上一步");
    expect(html).toContain("下一步");
    expect(html).toContain("自动播放");
    expect(html).toContain('class="replay-step active"');
    expect(html).toContain("编辑人数");
    expect(html).toContain("加关系");
    // before → after 的精简 diff
    expect(html).toContain("德明");
    // 失败事件显示错误
    expect(html).toContain("缺父");
    // 会话统计：6 个事件
    expect(html).toContain('<div class="stat-number">6</div>');
  });

  test("按类型过滤时间线", async () => {
    setupProject(true);
    const res = await app.request("/activity?session=sess-replay&type=mutation");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("显示 3 / 3 条");
    expect(html).toContain("数据修改");
  });

  test("回放内联脚本语法正确", async () => {
    setupProject(true);
    const res = await app.request("/activity?session=sess-replay");
    const html = await res.text();
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const target = scripts.find((s) => s.includes("replayToggle"));
    expect(target).toBeDefined();
    expect(() => new Function(target as string)).not.toThrow();
  });
});
