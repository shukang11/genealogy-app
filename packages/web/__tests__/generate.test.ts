/**
 * Generate output page tests — format/style controls SSR render, and
 * POST /api/generate with format=html produces output/index.html.
 *
 * Uses app.request() to test the Hono SSR/API routes without a real server.
 * PDF generation requires a Node.js + Playwright runtime, covered by
 * core/renderer plugin tests; here only the html/both contract is exercised.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { Project } from "@genealogy/core";

let root: string;
let projectDir: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "genealogy-generate-"));
  projectDir = join(root, "project");
  const proj = new Project(projectDir);
  expect(proj.createProject("测试谱", "测试")).toBe(true);
  setProjectPath(projectDir);
});

afterAll(() => {
  setProjectPath(null);
  rmSync(root, { recursive: true, force: true });
});

describe("generate output SSR", () => {
  test("renders format radios, style options and preview frame", async () => {
    const res = await app.request("/generate");
    expect(res.status).toBe(200);
    const html = await res.text();

    // 格式单选：仅 HTML / HTML + PDF / 仅 PDF
    expect(html).toContain('name="format" value="html"');
    expect(html).toContain('name="format" value="both"');
    expect(html).toContain('name="format" value="pdf"');

    // 风格下拉两个模板 + 提示
    expect(html).toContain('<option value="modern">现代风格 (modern)</option>');
    expect(html).toContain('<option value="generation">传统世代风格 (generation)</option>');
    expect(html).toContain('id="template-hint"');

    // 内嵌预览 iframe（无需下载即可看）
    expect(html).toContain('id="output-frame"');
    expect(html).toContain('id="output-link"');
    expect(html).toContain('id="pdf-link"');
  });
});

describe("POST /api/generate", () => {
  test("format=html generates output/index.html", async () => {
    const res = await app.request("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template: "modern", format: "html" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.format).toBe("html");

    const indexHtml = join(projectDir, "output", "index.html");
    expect(existsSync(indexHtml)).toBe(true);
    const content = readFileSync(indexHtml, "utf8");
    expect(content).toContain("测试谱");
  });

  test("legacy pdf:true maps to both format", async () => {
    const res = await app.request("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template: "generation", pdf: true }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.format).toBe("both");
    // html 仍生成（both 契约）；pdf 文件需 Node 运行时，不断言文件
    expect(existsSync(join(projectDir, "output", "index.html"))).toBe(true);
  });
});