/**
 * Tests for renderPdfTemplate — cover + roster print template.
 *
 * Verifies cover content, roster structure, life-span formatting, ordering,
 * and adversarial inputs (empty data, HTML-injecting names).
 */

import { describe, test, expect } from "bun:test";
import { renderPdfTemplate } from "../src/pdf";
import type { TemplateData, Person, GenerationGroup } from "@genealogy/core";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makePerson(id: string, name: string, overrides: Partial<Person> = {}): Person {
  return { id, name, ...overrides } as Person;
}

function makeTemplateData(overrides: Partial<TemplateData> = {}): TemplateData {
  const generations: GenerationGroup[] = [
    {
      number: 1,
      name: "第一世",
      persons: [
        makePerson("g1a", "甲", { birth_year: 1900, death_year: 1970, courtesy_name: "字甲", birth_order_text: "长" }),
        makePerson("g1b", "乙", { birth_year: 1930 }),
      ],
    },
    {
      number: 2,
      name: "第二世",
      persons: [
        makePerson("g2a", "丙", { birth_order: 2 }),
        makePerson("g2b", "丁", { birth_order: 1 }),
      ],
    },
  ];
  const defaults: TemplateData = {
    project: { name: "测试家族", description: "演示描述", version: "1.0" },
    generations,
    allPersons: [],
    allRelationships: [],
    totalPersons: 4,
    totalGenerations: 2,
    totalRelationships: 3,
  };
  return { ...defaults, ...overrides } as TemplateData;
}

// ─── Cover ─────────────────────────────────────────────────────────────────────

describe("renderPdfTemplate — cover", () => {
  test("renders project name, description, totals and version", () => {
    const html = renderPdfTemplate(makeTemplateData());
    expect(html).toContain(">测试家族<");
    expect(html).toContain("演示描述");
    expect(html).toContain("2 世 · 4 人");
    // 版本号不再上封面，只出现在每页页脚
    expect(html).toContain("版本 1.0");
    expect(html).toContain("生成于 ");
  });

  test("cover title prefers project.title and falls back to name", () => {
    const fallback = renderPdfTemplate(makeTemplateData());
    expect(fallback).toContain("<h1>测试家族</h1>");
    const withTitle = renderPdfTemplate(
      makeTemplateData({ project: { name: "demo_project", title: "张氏族谱", description: "", version: "0.1.0" } }),
    );
    expect(withTitle).toContain("<h1>张氏族谱</h1>");
    expect(withTitle).not.toContain("<h1>demo_project</h1>");
  });

  test("omits description and version when absent", () => {
    const html = renderPdfTemplate(
      makeTemplateData({ project: { name: "家族", description: "", version: "" } }),
    );
    expect(html).toContain(">家族<");
    expect(html).not.toContain(">演示描述<");
    expect(html).not.toContain("版本");
  });
});

// ─── Roster ───────────────────────────────────────────────────────────────────

describe("renderPdfTemplate — roster", () => {
  test("renders roster title and de-duplicated generation headers", () => {
    const html = renderPdfTemplate(makeTemplateData());
    expect(html).toContain("族人名录");
    // Ordinal terms (第一世/第二世) are shown on their own, no "第N世 · 第N世" duplication.
    expect(html).toContain(">第一世<");
    expect(html).toContain(">第二世<");
    expect(html).not.toContain("第1世 · 第一世");
    expect(html).not.toContain("第2世 · 第二世");
  });

  test("non-ordinal generation titles get the 第N世 prefix (e.g. 始祖)", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [
          {
            number: 1,
            name: "始祖",
            persons: [makePerson("g1a", "甲")],
          },
        ],
        totalGenerations: 1,
        totalPersons: 1,
      }),
    );
    expect(html).toContain("第1世 · 始祖");
  });

  test("formats birth-death life span", () => {
    const html = renderPdfTemplate(makeTemplateData());
    expect(html).toContain("1900 - 1970");
    expect(html).toContain("1930 - 今");
  });

  test("sorts persons within a generation by birth_order", () => {
    const html = renderPdfTemplate(makeTemplateData());
    // In gen 2: 丁 (order 1) must appear before 丙 (order 2).
    expect(html.indexOf(">丁<")).toBeGreaterThan(-1);
    expect(html.indexOf(">丙<")).toBeGreaterThan(html.indexOf(">丁<"));
  });

  test("renders courtesy name (字)", () => {
    const html = renderPdfTemplate(makeTemplateData());
    expect(html).toContain("字甲");
  });
});

// ─── Adversarial ──────────────────────────────────────────────────────────────

describe("renderPdfTemplate — adversarial", () => {
  test("empty generations renders without crash and shows empty hint", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [],
        totalPersons: 0,
        totalGenerations: 0,
      }),
    );
    expect(html).toContain("暂无族人数据。");
  });

  test("HTML-injecting name is escaped", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [
          {
            number: 1,
            name: "第一世",
            persons: [makePerson("x1", "<script>alert(1)</script>")],
          },
        ],
      }),
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });
});
