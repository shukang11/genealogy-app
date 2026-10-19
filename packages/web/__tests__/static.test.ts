/**
 * Static file serving + SSR route tests
 *
 * Uses app.request() to test Hono routes without a real HTTP server.
 */

import { describe, test, expect } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { Project, TOOL_VERSION } from "@genealogy/core";

// ─── Static asset serving (prototypes/shared/assets/ + web/assets → /assets/*) ──

describe("/assets/* — static file serving", () => {
  test("serves shared.css (200)", async () => {
    const res = await app.request("/assets/shared.css");
    expect(res.status).toBe(200);
  });

  test("serves Font Awesome CSS (200)", async () => {
    const res = await app.request(
      "/assets/vendor/fontawesome/css/all.min.css",
    );
    expect(res.status).toBe(200);
  });

  test("serves local D3 for the family tree (200)", async () => {
    const res = await app.request("/assets/vendor/d3/d3.min.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("d3js.org");
  });

  test("serves the single token source as /assets/tokens.css (200)", async () => {
    const res = await app.request("/assets/tokens.css");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("--sa-bg");
  });

  test("returns 404 for non-existent asset", async () => {
    const res = await app.request("/assets/nonexistent.js");
    expect(res.status).toBe(404);
  });
});

// ─── Non-existent routes ──────────────────────────────────────────────────

describe("unmatched routes", () => {
  test("GET /nonexistent returns 404", async () => {
    const res = await app.request("/nonexistent");
    expect(res.status).toBe(404);
  });
});

// ─── Path traversal security — /assets/* ──────────────────────────────────

describe("path traversal — /assets/*", () => {
  test("GET /assets/../../../package.json returns 404", async () => {
    const res = await app.request("/assets/../../../package.json");
    expect(res.status).toBe(404);
  });

  test("GET /assets/..%2F..%2F..%2Fpackage.json (URL-encoded) returns 404", async () => {
    const res = await app.request(
      "/assets/..%2F..%2F..%2Fpackage.json",
    );
    expect(res.status).toBe(404);
  });
});

// ─── Output serving — /output/* (no project loaded) ───────────────────────

describe("/output/* — served output (no project loaded)", () => {
  test("GET /output/index.html returns 404 when no project is loaded", async () => {
    const res = await app.request("/output/index.html");
    expect(res.status).toBe(404);
  });

  test("GET /output/ returns 404 when no project is loaded", async () => {
    const res = await app.request("/output/");
    expect(res.status).toBe(404);
  });
});

// ─── Path traversal security — /output/* ──────────────────────────────────

describe("path traversal — /output/*", () => {
  test("GET /output/../../../etc/passwd returns 404", async () => {
    const res = await app.request("/output/../../../etc/passwd");
    expect(res.status).toBe(404);
  });

  test("GET /output/../../../package.json returns 404", async () => {
    const res = await app.request("/output/../../../package.json");
    expect(res.status).toBe(404);
  });

  test("GET /output/..%2F..%2F..%2Fetc%2Fpasswd (URL-encoded) returns 404", async () => {
    const res = await app.request(
      "/output/..%2F..%2F..%2Fetc%2Fpasswd",
    );
    expect(res.status).toBe(404);
  });
});

// ─── Persons SSR — generation filter, meta, row actions ────────────────────

describe("persons SSR", () => {
  /** 覆写某世代的 persons.toml（模板为空，测试需显式提供人物数据）。 */
  function writeGenPersons(projectDir: string, num: number, blocks: string[]): void {
    const genDir = readdirSync(projectDir).find((e) =>
      e.startsWith(`gen${String(num).padStart(2, "0")}_`),
    );
    if (!genDir) throw new Error(`generation ${num} directory not found`);
    writeFileSync(
      join(projectDir, genDir, "persons.toml"),
      `[meta]\ngeneration_name = "第${num}世"\n\n${blocks.join("\n\n")}\n`,
      "utf-8",
    );
  }

  function setupProject(): string {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-persons-"));
    const projectDir = join(dir, "project");
    const proj = new Project(projectDir);
    expect(proj.createProject("测试谱", "测试")).toBe(true);
    expect(proj.addTomlGeneration(2, "第二世")).toBe(true);
    writeGenPersons(projectDir, 1, [
      '[[persons]]\nid = "gen01_test_001"\nname = "张三"\ngender = "male"',
      '[[persons]]\nid = "gen01_test_002"\nname = "李四"\ngender = "female"',
    ]);
    writeGenPersons(projectDir, 2, [
      '[[persons]]\nid = "gen02_test_001"\nname = "张三丰"\ngender = "male"',
      '[[persons]]\nid = "gen02_test_002"\nname = "王五"\ngender = "male"',
    ]);
    setProjectPath(projectDir);
    return dir;
  }

  test("renders meta, gen filter tabs and row actions", async () => {
    const dir = setupProject();
    try {
      const res = await app.request("/persons");
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html).toContain('收录 <span class="num-em" id="personCount">4</span> 人 · 凡 <span class="num-em">2</span> 世');
      expect(html).toContain('class="gen-filter"');
      expect(html).toContain('href="/persons" class="gen-block active">全部');
      expect(html).toContain('href="/persons?gen=1" class="gen-block">1 世');
      expect(html).toContain('<th>世代</th>');
      expect(html).toContain('class="add-btn"');
      expect(html).toContain('class="row-btn"');
      expect(html).toContain('class="row-btn row-btn-danger"');
      expect(html).toContain('class="gen-badge"');
      // 2 世 × 2 示例人 = 4 行
      expect(html.split('class="gen-badge"').length - 1).toBe(4);
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("filters rows and activates tab via ?gen=N", async () => {
    const dir = setupProject();
    try {
      const res = await app.request("/persons?gen=2");
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html.split('class="gen-badge"').length - 1).toBe(2);
      expect(html).toContain('href="/persons?gen=2" class="gen-block active">2 世');
      expect(html).toContain('href="/persons" class="gen-block">全部');
      expect(html).toContain('id="personCount">2</span> 人');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("empty generation renders no rows", async () => {
    const dir = setupProject();
    try {
      const res = await app.request("/persons?gen=99");
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html.split('class="gen-badge"').length - 1).toBe(0);
      expect(html).toContain('id="persons-tbody"');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ─── Dashboard SSR — project overview sections ─────────────────────────────

describe("dashboard SSR", () => {
  test("renders validation banner, quality row, gen links and meta", async () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-dash-"));
    const projectDir = join(dir, "project");
    try {
      const proj = new Project(projectDir);
      expect(proj.createProject("测试谱", "测试")).toBe(true);
      setProjectPath(projectDir);

      const res = await app.request("/");
      expect(res.status).toBe(200);
      const html = await res.text();

      // 校验状态条 + 数据质量行
      expect(html).toContain('class="status-banner');
      expect(html).toContain("当前校验通过");
      expect(html).toContain('class="quality-row"');
      expect(html).toContain("孤儿节点");
      expect(html).toContain("校验错误");
      expect(html).toContain("校验警告");

      // 世代串接条为指向 /persons?gen=N 的链接
      expect(html).toContain('href="/persons?gen=1"');

      // 页头 meta：版本 tag（初值 = 工具版本单源）+ 副标题
      expect(html).toContain(`class="tag">v${TOOL_VERSION}`);
      expect(html).toContain("续修于丙午年");
      expect(html).toContain("收录族人");
      expect(html).toContain('class="actions-grid"');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ─── Generation Manager SSR — inline client script integrity ──────────────

describe("generation manager SSR", () => {
  test("inline script parses without syntax error (quote-nesting regression)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-genmgr-"));
    const projectDir = join(dir, "project");
    try {
      const proj = new Project(projectDir);
      expect(proj.createProject("测试谱", "测试")).toBe(true);
      setProjectPath(projectDir);

      const res = await app.request("/generations");
      expect(res.status).toBe(200);
      const html = await res.text();

      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      const target = scripts.find((s) => s.includes("loadGenerations"));
      expect(target).toBeDefined();
      // 内联脚本若引号嵌套错误会抛 SyntaxError → 页面一直 loading
      expect(() => new Function(target as string)).not.toThrow();
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
