/**
 * Tests for HtmlOutputPlugin — file output behavior.
 *
 * Uses a mock TemplateRenderer to avoid depending on the renderer package.
 */

import { describe, test, expect, afterAll } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { HtmlOutputPlugin } from "../src/output/html-plugin";
import type { TemplateRenderer, TemplateData } from "../src/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const mockRenderer: TemplateRenderer = {
  render(_templateName: string, _data: TemplateData): string {
    return "<html><body>Test Family</body></html>";
  },
};

const minimalTemplateData: TemplateData = {
  project: { name: "测试家族", description: "用于测试" },
  generations: [],
  allPersons: [],
  allRelationships: [],
  totalPersons: 0,
  totalGenerations: 0,
  totalRelationships: 0,
};

// Temp directory for disk-write tests
const TEMP_DIR = join(import.meta.dir, "__temp_html_test__");

afterAll(() => {
  if (existsSync(TEMP_DIR)) {
    rmSync(TEMP_DIR, { recursive: true, force: true });
  }
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("HtmlOutputPlugin", () => {
  // Test 1: basic HTML file generation
  test("generates index.html with rendered content", async () => {
    const plugin = new HtmlOutputPlugin(mockRenderer);
    const result = await plugin.generate(minimalTemplateData, {
      outputDir: TEMP_DIR,
    });

    expect(result.files.length).toBe(1);
    expect(result.files[0].path).toContain("index.html");
    expect(result.files[0].content).toBe(
      "<html><body>Test Family</body></html>",
    );
  });

  // Test 2: file actually written to disk
  test("writes index.html to disk", async () => {
    const plugin = new HtmlOutputPlugin(mockRenderer);
    await plugin.generate(minimalTemplateData, {
      outputDir: TEMP_DIR,
    });

    const outputPath = join(TEMP_DIR, "index.html");
    expect(existsSync(outputPath)).toBe(true);
    const content = readFileSync(outputPath, "utf-8");
    expect(content).toContain("Test Family");
  });

  // Test 3: assets directory is copied
  test("copies assets directory to output", async () => {
    const plugin = new HtmlOutputPlugin(mockRenderer);
    await plugin.generate(minimalTemplateData, {
      outputDir: TEMP_DIR,
    });

    // Assets should exist at outputDir/assets/
    const assetsDir = join(TEMP_DIR, "assets");
    expect(existsSync(assetsDir)).toBe(true);
  });

  // Test 4: graceful degradation when assets are missing
  test("does not throw when assets are missing", async () => {
    const plugin = new HtmlOutputPlugin(mockRenderer);
    const isolatedDir = join(TEMP_DIR, "no-assets");

    let result;
    expect(async () => {
      result = await plugin.generate(minimalTemplateData, {
        outputDir: isolatedDir,
      });
    }).not.toThrow();

    // Should still return index.html
    expect(result!.files.length).toBe(1);
    expect(result!.files[0].path).toContain("index.html");
  });
});
