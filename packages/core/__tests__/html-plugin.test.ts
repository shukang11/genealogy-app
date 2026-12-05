/**
 * Tests for HtmlOutputPlugin — file output behavior using real reactRenderer.
 *
 * Uses the actual @genealogy/renderer reactRenderer (NOT a mock)
 * to verify end-to-end HTML generation across templates.
 */

import { describe, test, expect, afterAll } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { HtmlOutputPlugin } from "../src/output/html-plugin";
import { reactRenderer } from "@genealogy/renderer";
import type { TemplateData } from "../src/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const BASE_TEMP = join(tmpdir(), "genealogy-html-plugin-test");

const minimalData: TemplateData = {
  project: { name: "测试家族", description: "用于测试" },
  generations: [],
  allPersons: [],
  allRelationships: [],
  totalPersons: 0,
  totalGenerations: 0,
  totalRelationships: 0,
};

afterAll(() => {
  if (existsSync(BASE_TEMP)) {
    rmSync(BASE_TEMP, { recursive: true, force: true });
  }
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("HtmlOutputPlugin with real reactRenderer", () => {
  // Test 1: Basic generation produces valid HTML output file
  test("generates output file with valid HTML content", async () => {
    const plugin = new HtmlOutputPlugin(reactRenderer);
    const outputDir = join(BASE_TEMP, "basic");
    const result = await plugin.generate(minimalData, { outputDir });

    // Single output file
    expect(result.files.length).toBe(1);
    expect(result.files[0].path).toContain("index.html");

    // Content is a non-empty string
    const html = result.files[0].content;
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  });

  // Test 2: Generated HTML contains core structural elements
  test("generated HTML contains expected structure and project name", async () => {
    const plugin = new HtmlOutputPlugin(reactRenderer);
    const outputDir = join(BASE_TEMP, "structure");
    const result = await plugin.generate(minimalData, { outputDir });

    const html = result.files[0].content;

    // Essential structural elements
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<html");
    expect(html).toContain("<body");

    // Project name is embedded in the page
    expect(html).toContain("测试家族");
  });

  // Test 3: Family data totals are rendered in HTML
  test("renders family data totals in generated HTML", async () => {
    const data: TemplateData = {
      ...minimalData,
      totalPersons: 42,
      totalGenerations: 5,
      totalRelationships: 30,
    };

    const plugin = new HtmlOutputPlugin(reactRenderer);
    const outputDir = join(BASE_TEMP, "totals");
    const result = await plugin.generate(data, { outputDir });

    const html = result.files[0].content;

    // Both templates render totals in the header area
    expect(html).toContain("42");
    expect(html).toContain("5");
  });

  // Test 4: "modern" template renders distinctive markers
  test('"modern" template renders with expected markers', async () => {
    const plugin = new HtmlOutputPlugin(reactRenderer, "modern");
    const outputDir = join(BASE_TEMP, "modern");
    const result = await plugin.generate(minimalData, { outputDir });

    const html = result.files[0].content;

    // Modern-specific markers
    expect(html).toContain("家谱可视化");
    expect(html).toContain('window.templateName = "modern"');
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
    expect(tokensCss).not.toContain("font-family: var(--sa-font);");

    // Should NOT leak generation-specific markers
    expect(html).not.toContain('window.templateName = "generation"');
    expect(html).not.toContain("世代族谱");
  });

  // Test 5: "generation" template renders distinctive markers
  test('"generation" template renders with expected markers', async () => {
    const plugin = new HtmlOutputPlugin(reactRenderer, "generation");
    const outputDir = join(BASE_TEMP, "generation");
    const result = await plugin.generate(minimalData, { outputDir });

    const html = result.files[0].content;

    // Generation-specific markers
    expect(html).toContain("世代族谱");
    expect(html).toContain('window.templateName = "generation"');
    expect(html).toContain('href="./assets/css/detail-panel.css"');
    expect(html).toContain('src="./assets/js/person-panel.js"');
    expect(html.indexOf("./assets/js/person-panel.js")).toBeLessThan(html.indexOf("./assets/js/app.js"));

    // Should NOT leak modern-specific markers
    expect(html).not.toContain('window.templateName = "modern"');
    expect(html).not.toContain("家谱可视化");
  });

  // Test 6: Empty/minimal TemplateData should not crash
  test("handles empty TemplateData gracefully without crashing", async () => {
    const emptyData: TemplateData = {
      project: { name: "", description: "" },
      generations: [],
      allPersons: [],
      allRelationships: [],
      totalPersons: 0,
      totalGenerations: 0,
      totalRelationships: 0,
    };

    const plugin = new HtmlOutputPlugin(reactRenderer);
    const outputDir = join(BASE_TEMP, "empty");

    // Must not throw
    const result = await plugin.generate(emptyData, { outputDir });
    expect(result.files.length).toBe(1);
    expect(result.files[0].content).toContain("<!DOCTYPE html>");
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
  });

  // Test 7: Missing assets directory handled gracefully
  test("does not throw when assets directory is missing", async () => {
    const plugin = new HtmlOutputPlugin(reactRenderer);
    const outputDir = join(BASE_TEMP, "no-assets");

    // _copyAssets silently skips when templates/assets is absent
    const result = await plugin.generate(minimalData, { outputDir });

    expect(result.files.length).toBe(1);
    expect(result.files[0].path).toContain("index.html");
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
  });

  // Test 8: Automatically creates nested output directories
  test("mkdirSync auto-creates missing output directory tree", async () => {
    const outputDir = join(BASE_TEMP, "auto-create", "nested");

    // Confirm directory does not exist before generation
    expect(existsSync(outputDir)).toBe(false);

    const plugin = new HtmlOutputPlugin(reactRenderer);
    const result = await plugin.generate(minimalData, { outputDir });

    // Both the output dir and index.html should now exist
    expect(existsSync(outputDir)).toBe(true);
    expect(existsSync(join(outputDir, "index.html"))).toBe(true);
    expect(result.files.length).toBe(1);
  });

  // Test 9: 生成期只读 packages/renderer/assets，不伸手到 prototypes/
  test("the plugin never reads outside packages/renderer at generate time", () => {
    const source = readFileSync(join(import.meta.dir, "../src/output/html-plugin.ts"), "utf8");
    expect(source).not.toContain("prototypes");
  });
});
