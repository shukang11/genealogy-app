/**
 * Tests for renderModernTemplate — modern D3.js-based family tree template.
 *
 * Verifies HTML structure, data embedding, title rendering, totals,
 * and adversarial inputs (empty data, special characters).
 */

import { describe, test, expect } from "bun:test";
import { renderModernTemplate } from "../src/modern";
import type { TemplateData } from "@genealogy/core";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const minimalData: TemplateData = {
  project: { name: "测试家族", description: "用于测试" },
  generations: [],
  allPersons: [],
  allRelationships: [],
  totalPersons: 42,
  totalGenerations: 5,
  totalRelationships: 30,
};

function render(data: TemplateData): string {
  return renderModernTemplate(data);
}

// ─── Core Output ──────────────────────────────────────────────────────────────

describe("renderModernTemplate — core output", () => {
  test("HTML contains D3.js script tag", () => {
    const html = render(minimalData);
    expect(html).toContain('<script src="./assets/vendor/d3.min.js">');
  });

  test("HTML contains tailwind.js script tag", () => {
    const html = render(minimalData);
    expect(html).toContain('<script src="./assets/vendor/tailwind.js">');
  });

  test("HTML contains Font Awesome CSS link", () => {
    const html = render(minimalData);
    expect(html).toContain(
      '<link rel="stylesheet" href="./assets/vendor/fontawesome/css/all.min.css"/>',
    );
  });
});

// ─── Data Embedding ───────────────────────────────────────────────────────────

describe("renderModernTemplate — data embedding", () => {
  test("HTML embeds familyData as window.familyData JSON", () => {
    const html = render(minimalData);
    expect(html).toContain("window.familyData = ");
    expect(html).toContain('"project":');
    expect(html).toContain('"totalPersons":42');
    expect(html).toContain('"totalGenerations":5');
  });

  test('HTML embeds template name as "modern"', () => {
    const html = render(minimalData);
    expect(html).toContain('window.templateName = "modern"');
  });

  test("familyDataJson contains project name in JSON form", () => {
    const html = render(minimalData);
    // The project name appears both in the title (as text) and in
    // the embedded JSON (as a JSON string). Verify the JSON form.
    expect(html).toContain('"name":"测试家族"');
  });
});

// ─── Title & Totals ───────────────────────────────────────────────────────────

describe("renderModernTemplate — title and totals", () => {
  test("HTML title contains project.name + 家谱可视化", () => {
    const html = render(minimalData);
    expect(html).toContain("测试家族 - 家谱可视化");
  });

  test("HTML renders totalPersons count", () => {
    const html = render(minimalData);
    // The modern template renders: 共 {totalPersons} 位族人
    expect(html).toContain("42 位族人");
  });

  test("HTML renders totalGenerations count", () => {
    const html = render(minimalData);
    // The modern template renders: {totalGenerations} 个世代
    expect(html).toContain("5 个世代");
  });

  test("totals change with different data", () => {
    const html = render({ ...minimalData, totalPersons: 100, totalGenerations: 10 });
    expect(html).toContain("100 位族人");
    expect(html).toContain("10 个世代");
  });
});

// ─── Adversarial: Empty Data ──────────────────────────────────────────────────

describe("renderModernTemplate — adversarial: empty data", () => {
  test("zero totalPersons does not crash", () => {
    const emptyData: TemplateData = {
      project: { name: "", description: "" },
      generations: [],
      allPersons: [],
      allRelationships: [],
      totalPersons: 0,
      totalGenerations: 0,
      totalRelationships: 0,
    };

    // Must not throw
    const html = render(emptyData);
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  });

  test("zero totalPersons renders 0 in output", () => {
    const html = render({ ...minimalData, totalPersons: 0, totalGenerations: 0 });
    expect(html).toContain("0 位族人");
    expect(html).toContain("0 个世代");
  });

  test("empty project name does not crash", () => {
    const html = render({
      ...minimalData,
      project: { name: "", description: "" },
    });
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
  });
});

// ─── Adversarial: Special Characters ──────────────────────────────────────────

describe("renderModernTemplate — adversarial: special characters", () => {
  const safeName = "测试家族";
  const xssName = '测试"家族"<script>alert(1)</script>';

  test("double quotes in project name are HTML-escaped in title", () => {
    const html = render({
      ...minimalData,
      project: { name: xssName, description: "" },
    });
    // React's renderToStaticMarkup escapes " → &quot; in text content
    expect(html).toContain("&quot;家族&quot;");
  });

  test("angle brackets in project name are HTML-escaped in title", () => {
    const html = render({
      ...minimalData,
      project: { name: xssName, description: "" },
    });
    // React's renderToStaticMarkup escapes < → &lt; and > → &gt;
    expect(html).toContain("&lt;script&gt;");
  });

  test("project name with HTML tags does NOT inject raw script tag", () => {
    const html = render({
      ...minimalData,
      project: { name: xssName, description: "" },
    });
    // React escapes text content: the title and h1 contain &lt;script&gt;,
    // never a raw <script> tag from user data.
    expect(html).toContain("&lt;script&gt;");

    // Count <script src= (actual external script tags), excluding the
    // data-injection script block and any literal "<script>" inside JSON strings.
    const srcScriptMatches = html.match(/<script src=/g) ?? [];
    // tailwind.js, d3.min.js, tree-metrics.js, person-panel.js, app.js
    expect(srcScriptMatches.length).toBe(5);
  });

  test("JSON-embedded project name preserves special characters literally", () => {
    const html = render({
      ...minimalData,
      project: { name: xssName, description: "" },
    });
    // JSON.stringify escapes " → \" and \ → \\, but < and > are literal.
    // Verify the JSON form of the project name appears (unescaped < > in JSON context).
    expect(html).toContain('"name":"测试\\"家族\\"<script>alert(1)</script>"');
  });

  test("safe project name has no escaping artifacts", () => {
    const html = render({
      ...minimalData,
      project: { name: safeName, description: "" },
    });
    // Safe name should appear verbatim in the title
    expect(html).toContain(">测试家族 - 家谱可视化<");
    // No escaping artifacts
    expect(html).not.toContain("&quot;");
    expect(html).not.toContain("&lt;");
  });
});

// ─── app.js DOM hooks ─────────────────────────────────────────────────────────

describe("renderModernTemplate — app.js DOM hooks", () => {
  test("provides every element id the shipped app.js queries", () => {
    const html = render(minimalData);
    expect(html).toContain('id="tree-container"');
    expect(html).toContain('id="search-input"');
    expect(html).toContain('id="zoom-in"');
    expect(html).toContain('id="zoom-out"');
    expect(html).toContain('id="zoom-fit"');
    expect(html).toContain('id="detail-panel"');
    expect(html).toContain('class="detail-panel"');
    expect(html).toContain('href="./assets/css/tokens.css"');
    expect(html).toContain('href="./assets/css/detail-panel.css"');
    expect(html.indexOf("./assets/css/detail-panel.css")).toBeGreaterThan(html.indexOf("./assets/css/tokens.css"));
    expect(html).toContain('src="./assets/js/person-panel.js"');
    expect(html.indexOf("./assets/js/person-panel.js")).toBeLessThan(html.indexOf("./assets/js/app.js"));
    expect(html).not.toContain("w-96");
    expect(html).not.toContain("shadow-2xl");
    expect(html).toContain('id="panel-name"');
    expect(html).toContain('id="panel-close"');
    expect(html).toContain('id="detail-grid"');
    expect(html).toContain('id="relations-container"');
  });

  test("wraps content in the .main state container app.js drives", () => {
    const html = render(minimalData);
    expect(html).toContain('class="main');
    expect(html).toContain('data-state="loading"');
    expect(html).toContain("<main");
    expect(html).toContain("</main>");
  });
});
