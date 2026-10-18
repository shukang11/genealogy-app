/**
 * About page SSR tests — statically available without a loaded project,
 * brand block and info rows present; with a loaded project the sidebar
 *「关于」link renders and is marked active.
 *
 * Uses app.request() to test the Hono SSR route without a real server.
 */

import { describe, test, expect } from "bun:test";
import { TOOL_VERSION } from "@genealogy/core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { Project } from "@genealogy/core";

describe("about SSR", () => {
  test("renders 200 with brand, version and info rows without a project", async () => {
    const res = await app.request("/about");
    expect(res.status).toBe(200);
    const html = await res.text();

    // 页面标题与当前页态
    expect(html).toContain("<title>关于 —");
    expect(html).toContain("<h1>关于</h1>");

    // 品牌区：logo / 名称 / 版本徽章
    expect(html).toContain('class="about-brand"');
    expect(html).toContain('class="fa-solid fa-scroll"');
    expect(html).toContain("<h3>样例</h3>");
    expect(html).toContain(`v${TOOL_VERSION}`);

    // 信息行
    expect(html).toContain('class="about-row"');
    expect(html).toContain("TOML（genealogy.yaml + genNN_*/persons.toml）");
    expect(html).toContain("静态 HTML 族谱");
  });

  test("sidebar「关于」link is present and active when a project is loaded", async () => {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-about-"));
    const projectDir = join(dir, "project");
    const proj = new Project(projectDir);
    expect(proj.createProject("测试谱", "测试")).toBe(true);
    setProjectPath(projectDir);
    try {
      const res = await app.request("/about");
      expect(res.status).toBe(200);
      const html = await res.text();

      // 死链修复验证：Sidebar 渲染「关于」链接且当前页高亮
      expect(html).toContain('href="/about"');
      expect(html).toContain('class="nav-link active"');
      expect(html).toContain("<title>关于 — 测试谱 — 样例</title>");
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});