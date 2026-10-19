/**
 * Tests for renderPdfTemplate — cover + roster print template.
 *
 * Verifies cover content, roster structure, life-span formatting, ordering,
 * and adversarial inputs (empty data, HTML-injecting names).
 */

import { describe, test, expect } from "bun:test";
import { renderPdfTemplate } from "../src/pdf";
import type { TemplateData, Person, GenerationGroup, Relationship } from "@genealogy/core";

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
  test("renders project name, description, totals and generation date", () => {
    const html = renderPdfTemplate(makeTemplateData());
    expect(html).toContain(">测试家族<");
    expect(html).toContain("演示描述");
    expect(html).toContain("2 世 · 4 人");
    expect(html).not.toContain("版本 1.0");
    expect(html).not.toContain("page-footer");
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

  test("lists spouses and children under the person, without a second biography", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [
          {
            number: 1,
            name: "第一世",
            persons: [
              makePerson("father", "守荣", { birth_order_text: "始祖" }),
              makePerson("wife", "王氏"),
              makePerson("wife2", "李氏"),
            ],
          },
          {
            number: 2,
            name: "第二世",
            persons: [
              makePerson("son", "文昇", { birth_order: 1, birth_order_text: "长子", birth_year: 1630, death_year: 1690 }),
              makePerson("daughter", "张氏", { birth_order: 2, birth_order_text: "长女", married_to: "适赵氏" }),
            ],
          },
        ],
        allRelationships: [
          { type: "spouse", person1: "father", person2: "wife" },
          { type: "spouse", person1: "father", person2: "wife2" },
          { type: "parent_child", parent: "father", child: "son" },
          { type: "parent_child", parent: "father", child: "daughter" },
        ] as Relationship[],
      }),
    );
    const fatherAt = html.indexOf(">守荣<");
    const sonBlock = html.indexOf(">文昇<");
    expect(fatherAt).toBeGreaterThan(-1);
    expect(html.indexOf(">配<")).toBeGreaterThan(fatherAt);
    expect(html.indexOf(">又配<")).toBeGreaterThan(html.indexOf(">配<"));
    expect(html).toContain("长子 文昇");
    expect(html).toContain("长女 张氏（适 赵氏）");
    // 子女只列名；生卒留在下一世他自己的块里
    expect(html.indexOf("1630 - 1690")).toBeGreaterThan(sonBlock);
    expect(html.slice(fatherAt, sonBlock)).not.toContain("1630 - 1690");
  });

  test("marks 出嗣 on the biological parent and 嗣 / 兼祧 on adoptive parents", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [
          {
            number: 1,
            name: "第一世",
            persons: [
              makePerson("bio", "生父", { birth_order: 1 }),
              makePerson("ad1", "嗣父甲", { birth_order: 2 }),
              makePerson("ad2", "嗣父乙", { birth_order: 3 }),
            ],
          },
          {
            number: 2,
            name: "第二世",
            persons: [makePerson("child", "文起", { birth_order_text: "次子" })],
          },
        ],
        allRelationships: [
          { type: "parent_child", parent: "bio", child: "child" },
          {
            type: "adoption_out",
            biological_parent: "bio",
            adoptive_parent: "ad1",
            adoptive_child: "child",
          },
          {
            type: "adoption_out",
            biological_parent: "bio",
            adoptive_parent: "ad2",
            adoptive_child: "child",
          },
        ] as Relationship[],
      }),
    );
    expect(html).toContain("次子 文起（出嗣 嗣父甲、嗣父乙）");
    expect(html).toContain("次子 文起（嗣，兼祧）");
    const bioAt = html.indexOf(">生父<");
    const ad1At = html.indexOf(">嗣父甲<");
    expect(html.indexOf("出嗣 嗣父甲")).toBeGreaterThan(bioAt);
    expect(html.indexOf("出嗣 嗣父甲")).toBeLessThan(ad1At);
  });

  test("people without relationships stay a single heading line", () => {
    const html = renderPdfTemplate(
      makeTemplateData({
        generations: [
          { number: 1, name: "第一世", persons: [makePerson("solo", "独人")] },
        ],
        allRelationships: [{ type: "spouse", person1: "solo", person2: "missing" }] as Relationship[],
      }),
    );
    expect(html).toContain(">独人<");
    expect(html).not.toContain(">配<");
    expect(html).not.toContain(">子女<");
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
