/**
 * generation.tsx — Renderer Tests (GAM Framework)
 *
 * Tests renderGenerationTemplate() output for:
 *  - CSS/JS dependency references in <head>
 *  - Title format with project name
 *  - Counts (persons/generations) in HTML
 *  - GAN: empty/null-like inputs, large datasets
 */

import { describe, test, expect } from "bun:test";
import { renderGenerationTemplate } from "../src/generation";
import type { TemplateData, Person, GenerationGroup } from "@genealogy/core";

// ─── Test Data Helpers ─────────────────────────────────────────────────────

/** Minimal valid Person fixture. */
function makePerson(id: string, name: string): Person {
  return { id, name } as Person;
}

/** Build a GenerationGroup with N persons. */
function makeGeneration(num: number, name: string, personCount: number): GenerationGroup {
  const persons = Array.from({ length: personCount }, (_, i) =>
    makePerson(`gen${String(num).padStart(2, "0")}_person_${String(i + 1).padStart(3, "0")}`, `${name}人物${i + 1}`),
  );
  return { number: num, name, persons };
}

/** Build minimal TemplateData. */
function makeTemplateData(overrides: Partial<TemplateData> = {}): TemplateData {
  const defaults: TemplateData = {
    project: { name: "测试家族", description: "测试描述" },
    generations: [makeGeneration(1, "第一世", 3)],
    allPersons: Array.from({ length: 3 }, (_, i) =>
      makePerson(`gen01_person_${String(i + 1).padStart(3, "0")}`, `人物${i + 1}`),
    ),
    allRelationships: [],
    totalPersons: 3,
    totalGenerations: 1,
    totalRelationships: 0,
  };
  return { ...defaults, ...overrides } as TemplateData;
}

// ─── Core Output Tests ─────────────────────────────────────────────────────

describe("renderGenerationTemplate — core output", () => {
  test("HTML includes generation.css stylesheet link", () => {
    const data = makeTemplateData();
    const html = renderGenerationTemplate(data);
    expect(html).toContain("generation.css");
    expect(html).toMatch(/<link[^>]*href="[^"]*generation\.css"/);
  });

  test("HTML includes D3.js script reference", () => {
    const data = makeTemplateData();
    const html = renderGenerationTemplate(data);
    expect(html).toContain("d3.min.js");
    expect(html).toMatch(/<script[^>]*src="[^"]*d3\.min\.js"/);
  });

  test("title contains project name and '世代族谱'", () => {
    const data = makeTemplateData({ project: { name: "张氏宗族", description: "" } });
    const html = renderGenerationTemplate(data);
    expect(html).toContain("<title>张氏宗族 - 世代族谱</title>");
    expect(html).toContain("世代族谱");
    expect(html).toContain("张氏宗族");
  });

  test("HTML contains total persons and generations counts", () => {
    const data = makeTemplateData({ totalPersons: 42, totalGenerations: 7 });
    const html = renderGenerationTemplate(data);
    expect(html).toContain("42 位族人");
    expect(html).toContain("7 个世代");
  });
});

// ─── GAN: Adversarial Tests ────────────────────────────────────────────────

describe("renderGenerationTemplate — adversarial (GAN)", () => {
  test("empty generations array produces valid HTML without crash", () => {
    const data = makeTemplateData({
      generations: [],
      allPersons: [],
      totalPersons: 0,
      totalGenerations: 0,
    });
    const html = renderGenerationTemplate(data);
    // Must still be valid HTML structure
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<html");
    expect(html).toContain("</html>");
    expect(html).toContain("0 位族人");
    expect(html).toContain("0 个世代");
  });

  test("20 generations — all generation names appear in embedded JSON data", () => {
    const generations: GenerationGroup[] = Array.from({ length: 20 }, (_, i) =>
      makeGeneration(i + 1, `第${i + 1}世`, 2),
    );
    const allPersons = generations.flatMap((g) => g.persons);
    const data = makeTemplateData({
      generations,
      allPersons,
      totalPersons: allPersons.length,
      totalGenerations: 20,
    });
    const html = renderGenerationTemplate(data);
    // Verify no crash and HTML is well-formed
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
    expect(html).toContain("40 位族人");
    expect(html).toContain("20 个世代");
    // Each generation name should be in the serialized JSON
    for (let i = 0; i < 20; i++) {
      expect(html).toContain(`第${i + 1}世`);
    }
  });

  test("zero persons and generations — renders without crash", () => {
    const data = makeTemplateData({
      generations: [],
      allPersons: [],
      allRelationships: [],
      totalPersons: 0,
      totalGenerations: 0,
      totalRelationships: 0,
    });
    expect(() => renderGenerationTemplate(data)).not.toThrow();
    const html = renderGenerationTemplate(data);
    expect(html).toContain("0 位族人");
    expect(html).toContain("0 个世代");
  });

  test("project name contains special characters — escapes correctly in HTML", () => {
    const data = makeTemplateData({
      project: { name: "Test & Family <\"Special\">", description: "" },
    });
    const html = renderGenerationTemplate(data);
    // React renderToStaticMarkup handles HTML entities
    expect(html).toContain("Test &amp; Family");
    expect(html).toContain("&lt;&quot;Special&quot;&gt;");
  });
});

// ─── Structure Tests ───────────────────────────────────────────────────────

describe("renderGenerationTemplate — structure integrity", () => {
  test("output starts with DOCTYPE and valid HTML5 structure", () => {
    const html = renderGenerationTemplate(makeTemplateData());
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain("<head>");
    expect(html).toContain("</head>");
    expect(html).toContain("<body");
    expect(html).toContain("</body>");
    expect(html).toContain("</html>");
  });

  test("window.familyData is injected with correct templateName", () => {
    const html = renderGenerationTemplate(makeTemplateData());
    expect(html).toContain('window.templateName = "generation"');
    expect(html).toContain("window.familyData");
  });

  test("all form fields exist for search functionality", () => {
    const html = renderGenerationTemplate(makeTemplateData());
    expect(html).toContain('id="search-input"');
    expect(html).toContain('id="detail-panel"');
    expect(html).toContain('class="detail-panel"');
    expect(html).toContain('href="./assets/css/tokens.css"');
    expect(html).toContain('href="./assets/css/detail-panel.css"');
    expect(html.indexOf("./assets/css/detail-panel.css")).toBeGreaterThan(html.indexOf("./assets/css/tokens.css"));
    expect(html).toContain('src="./assets/js/person-panel.js"');
    expect(html.indexOf("./assets/js/person-panel.js")).toBeLessThan(html.indexOf("./assets/js/app.js"));
    expect(html).not.toContain("w-96");
    expect(html).toContain('id="detail-panel-content"');
  });

  test("provides app.js DOM hooks (panel + main state container)", () => {
    const html = renderGenerationTemplate(makeTemplateData());
    expect(html).toContain('id="gen-main-container"');
    expect(html).toContain('id="panel-name"');
    expect(html).toContain('id="panel-close"');
    expect(html).toContain('id="detail-grid"');
    expect(html).toContain('id="relations-container"');
    expect(html).toContain('class="main');
    expect(html).toContain('data-state="loading"');
  });
});
