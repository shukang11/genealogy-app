/**
 * Generate output page tests — wizard SSR (选择 → 预览 → 下载) renders,
 * and POST /api/generate with format=html produces output/index.html and
 * returns the real generated file list.
 *
 * Uses app.request() to test the Hono SSR/API routes without a real server.
 * PDF generation requires a Node.js + Playwright runtime, covered by
 * core/renderer plugin tests; here only the html contract is exercised.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { Project, TomlDataSource } from "@genealogy/core";

let root: string;
let projectDir: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "genealogy-generate-"));
  projectDir = join(root, "project");
  const proj = new Project(projectDir);
  expect(proj.createProject("测试谱", "测试")).toBe(true);
  // 至少一名族人，避免空态（暂无谱牒数据）分支
  const gen = await new TomlDataSource(projectDir).loadGeneration(1);
  gen.persons.push({ id: "gen01_测试_001", name: "测试祖", gender: "male" });
  await new TomlDataSource(projectDir).saveGeneration(1, gen);
  setProjectPath(projectDir);
});

afterAll(() => {
  setProjectPath(null);
  rmSync(root, { recursive: true, force: true });
});

describe("generate output SSR", () => {
  test("renders wizard stepper, artifact cards and config rows", async () => {
    const res = await app.request("/generate");
    expect(res.status).toBe(200);
    const html = await res.text();

    // 向导步骤条（三阶段：选择产物 / 预览 / 下载）
    expect(html).toContain('id="stepper"');
    expect(html).toContain('id="step-1"');
    expect(html).toContain('id="step-2"');
    expect(html).toContain('id="step-3"');
    expect(html).toContain(">下载<");

    // 产物单选卡片：HTML 站点 / PDF 书册
    expect(html).toContain('id="card-html"');
    expect(html).toContain('name="artifact" value="html"');
    expect(html).toContain('id="card-pdf"');
    expect(html).toContain('name="artifact" value="pdf"');

    // 生成配置：待编数据（真实统计）+ 双模板（模板提示走 data-hint，不进脚本）
    expect(html).toContain("待编数据");
    expect(html).toContain("现代风格 (modern)");
    expect(html).toContain("传统世代风格 (generation)");
    expect(html).toContain('data-hint=');
    expect(html).toContain('id="template-hint"');

    // 真实产物预览 iframe（生成后注入 src）
    expect(html).toContain('id="preview-frame"');
    expect(html).toContain('id="preview-frame-pdf"');
    expect(html).toContain('id="download-section"');
    expect(html).toContain('id="download-now"');
    expect(html).toContain('id="download-frame"');
    expect(html).toContain("/api/generate/download?format=pdf");
    expect(html).not.toContain('id="dir-tree-html"');
    expect(html).not.toContain("buildTree");
  });

  test("inline script parses without syntax error (no HTML-escaped interpolation)", async () => {
    const res = await app.request("/generate");
    expect(res.status).toBe(200);
    const html = await res.text();

    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const target = scripts.find((s) => s.includes("generatePreview"));
    expect(target).toBeDefined();
    // 内联脚本若被 hono/html 转义（如 &quot;）会抛 SyntaxError → 页面交互全部失效
    expect(() => new Function(target as string)).not.toThrow();
    // 回归：脚本块不得出现 HTML 实体（此前注入 JSON 时引号被转义成 &quot;）
    expect(target).not.toContain("&quot;");
  });

  test("empty project renders 暂无谱牒数据 with 前往校验 link", async () => {
    const empty = mkdtempSync(join(tmpdir(), "genealogy-generate-empty-"));
    const emptyProjectDir = join(empty, "project");
    expect(new Project(emptyProjectDir).createProject("空谱", "测试")).toBe(true);
    setProjectPath(emptyProjectDir);
    try {
      const res = await app.request("/generate");
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("暂无谱牒数据");
      expect(html).toContain("href=\"/validation\"");
      expect(html).not.toContain('id="stepper"');
    } finally {
      // 恢复主测试项目路径，避免后续用例指向已删除的临时目录
      setProjectPath(projectDir);
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("POST /api/generate", () => {
  test("format=html generates output/index.html and returns file list", async () => {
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

    // 真实文件清单：包含 index.html（及静态资源）
    expect(Array.isArray(data.files)).toBe(true);
    expect(data.files.length).toBeGreaterThan(0);
    const paths = (data.files as Array<{ path: string; size: number }>).map((f) => f.path);
    expect(paths).toContain("index.html");
  });

  test("legacy pdf:true maps to both format (html contract preserved)", async () => {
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

describe("GET /api/generate/download", () => {
  test("format=html returns a zip attachment that contains index.html and skips pdf", async () => {
    const { writeFileSync } = await import("node:fs");
    const { inflateRawSync } = await import("node:zlib");
    writeFileSync(join(projectDir, "output", "genealogy.pdf"), "%PDF-1.4 leftover");

    const res = await app.request("/api/generate/download?format=html");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/zip");
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(res.headers.get("content-disposition")).toContain("filename*=UTF-8''");
    expect(decodeURIComponent(res.headers.get("content-disposition")!.split("filename*=UTF-8''")[1])).toBe("测试谱.zip");

    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
    const files = unzip(bytes, inflateRawSync);
    expect(files.has("index.html")).toBe(true);
    expect(files.get("index.html")!.toString("utf8")).toContain("测试谱");
    expect(files.has("genealogy.pdf")).toBe(false);
  });

  test("format=pdf returns the pdf as an attachment", async () => {
    const res = await app.request("/api/generate/download?format=pdf");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/pdf");
    expect(res.headers.get("content-disposition")).toContain('filename="genealogy.pdf"');
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe("%PDF-1.4 leftover");
  });

  test("missing pdf and unknown format are rejected", async () => {
    const { rmSync } = await import("node:fs");
    rmSync(join(projectDir, "output", "genealogy.pdf"));
    const missing = await app.request("/api/generate/download?format=pdf");
    expect(missing.status).toBe(404);

    const bad = await app.request("/api/generate/download?format=docx");
    expect(bad.status).toBe(400);
  });
});

/** 按本地文件头解开本项目写出的 ZIP（无 data descriptor）。 */
function unzip(
  buf: Buffer,
  inflateRawSync: (data: Buffer) => Buffer,
): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const payload = buf.subarray(dataStart, dataStart + compSize);
    files.set(name, method === 0 ? Buffer.from(payload) : inflateRawSync(payload));
    offset = dataStart + compSize;
  }
  return files;
}
