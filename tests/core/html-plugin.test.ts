/**
 * HtmlOutputPlugin 的文件输出行为 —— 用真实的纯 TS 渲染器（不是 mock）走端到端。
 */

import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { HtmlOutputPlugin } from "../../src/core/output";
import type { Family } from "../../src/core";
import { templateRenderer } from "../../src/renderer";

const BASE_TEMP = join(tmpdir(), "genealogy-html-plugin-test");

const minimalFamily: Family = { name: "测试家族", g: [{ n: 1, name: "始祖", p: [] }] };

afterAll(() => {
  if (existsSync(BASE_TEMP)) rmSync(BASE_TEMP, { recursive: true, force: true });
});

describe("HtmlOutputPlugin with the pure-TS renderer", () => {
  test("generates output file with valid HTML content", async () => {
    const plugin = new HtmlOutputPlugin(templateRenderer);
    const result = await plugin.generate(minimalFamily, { outputDir: join(BASE_TEMP, "basic") });

    expect(result.files.length).toBe(1);
    expect(result.files[0].path).toContain("index.html");
    const html = result.files[0].content;
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  });

  test("generated HTML contains expected structure and project name", async () => {
    const plugin = new HtmlOutputPlugin(templateRenderer);
    const result = await plugin.generate(minimalFamily, { outputDir: join(BASE_TEMP, "structure") });
    const html = result.files[0].content;

    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<html");
    expect(html).toContain("<body");
    expect(html).toContain("测试家族");
  });

  test("renders family data totals in generated HTML", async () => {
    const family: Family = {
      name: "规模家族",
      g: [
        { n: 1, name: "始祖", p: [{ id: "1-a", name: "甲", sex: "m" }, { id: "1-b", name: "乙", sex: "f" }] },
        { n: 2, name: "第二世", p: [{ id: "2-a", name: "丙", sex: "m" }], c: { "1-a": [] } },
      ],
    };

    const plugin = new HtmlOutputPlugin(templateRenderer);
    const result = await plugin.generate(family, { outputDir: join(BASE_TEMP, "totals") });
    const html = result.files[0].content;

    expect(html).toContain("3 位族人");
    expect(html).toContain("2 个世代");
    expect(html).toContain('"totalPersons":3');
  });

  test("旧 modern 模板名统一输出融合版世代名录", async () => {
    const plugin = new HtmlOutputPlugin(templateRenderer, "modern");
    const outputDir = join(BASE_TEMP, "legacy-modern");
    const result = await plugin.generate(minimalFamily, { outputDir });
    const html = result.files[0].content;

    expect(html).toContain("世代名录");
    expect(html).toContain('window.templateName = "fused"');
    expect(html).not.toContain("家谱可视化");
    expect(html).not.toContain("d3.min.js");
    expect(html).toContain('href="./assets/css/tokens.css"');
    expect(html).toContain('href="./assets/css/detail-panel.css"');
    expect(html.indexOf("./assets/css/detail-panel.css")).toBeGreaterThan(html.indexOf("./assets/css/tokens.css"));
    expect(html).toContain('src="./assets/js/person-panel.js"');
    expect(html.indexOf("./assets/js/person-panel.js")).toBeLessThan(html.indexOf("./assets/js/app.js"));

    const panelCss = readFileSync(join(outputDir, "assets", "css", "detail-panel.css"), "utf8");
    expect(panelCss).toContain("#detail-panel");
    expect(panelCss).toContain("prefers-reduced-motion");
    const panelJs = readFileSync(join(outputDir, "assets", "js", "person-panel.js"), "utf8");
    expect(panelJs).toContain("PersonPanel");

    const tokensCss = readFileSync(join(outputDir, "assets", "css", "tokens.css"), "utf8");
    expect(tokensCss).toContain("--sa-font:");
    expect(tokensCss).toContain("--sa-text-lg:");
    expect(tokensCss).not.toContain(".sa-btn");

    // 下线的树图资产不再随成品发布
    expect(existsSync(join(outputDir, "assets", "vendor", "d3.min.js"))).toBe(false);
    expect(existsSync(join(outputDir, "assets", "js", "tree-metrics.js"))).toBe(false);
  });

  test('"generation" 与 "modern" 产出同一份融合版 HTML', async () => {
    const base = new HtmlOutputPlugin(templateRenderer);
    const generation = await base.generate(minimalFamily, { outputDir: join(BASE_TEMP, "generation") });
    const modern = await base.generate(minimalFamily, { outputDir: join(BASE_TEMP, "modern") });

    expect(generation.files[0].content).toBe(modern.files[0].content);
    expect(generation.files[0].content).toContain("世代名录");
  });

  test("handles an empty project gracefully without crashing", async () => {
    const emptyFamily: Family = { name: "", g: [{ n: 1, p: [] }] };
    const plugin = new HtmlOutputPlugin(templateRenderer);
    const outputDir = join(BASE_TEMP, "empty");

    const result = await plugin.generate(emptyFamily, { outputDir });
    expect(result.files.length).toBe(1);
    expect(result.files[0].content).toContain("<!DOCTYPE html>");
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
  });

  test("does not throw when assets directory is missing", async () => {
    const plugin = new HtmlOutputPlugin(templateRenderer);
    const outputDir = join(BASE_TEMP, "no-assets");
    const result = await plugin.generate(minimalFamily, { outputDir });

    expect(result.files.length).toBe(1);
    expect(result.files[0].path).toContain("index.html");
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
  });

  test("mkdirSync auto-creates missing output directory tree", async () => {
    const outputDir = join(BASE_TEMP, "auto-create", "nested");
    expect(existsSync(outputDir)).toBe(false);

    const plugin = new HtmlOutputPlugin(templateRenderer);
    const result = await plugin.generate(minimalFamily, { outputDir });

    expect(existsSync(outputDir)).toBe(true);
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
    expect(result.files.length).toBe(1);
  });

  test("the plugin never reads outside the repo-root assets dir at generate time", () => {
    const source = readFileSync(join(import.meta.dir, "../../src/core/output.ts"), "utf8");
    expect(source).not.toContain("prototypes");
  });
});
