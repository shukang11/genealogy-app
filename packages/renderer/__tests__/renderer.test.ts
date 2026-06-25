/**
 * Renderer Tests
 *
 * Verifies reactRenderer.render() template routing logic:
 * - Correct template dispatch (generation vs modern)
 * - HTML structural output (<html>, <head>, <body>, project name)
 * - familyData JSON embedding
 * - Unknown template fallback
 * - Minimal data (no crash)
 */

import { describe, test, expect } from "bun:test";
import { reactRenderer } from "../src/index";
import type { TemplateData, Person, Relationship } from "@genealogy/core";

// ─── Shared minimal fixtures ────────────────────────────────────────────

const PROJECT = { name: "张氏族谱", description: "测试项目" };

const PERSON: Person = {
  id: "gen01_zhangsan_001",
  name: "张三",
  gender: "male",
  birth_year: 1900,
};

const RELATIONSHIP: Relationship = {
  type: "spouse",
  person1: "gen01_zhangsan_001",
  person2: "gen01_lishi_001",
};

const FULL_DATA: TemplateData = {
  project: PROJECT,
  generations: [
    { number: 1, name: "第一世", persons: [PERSON] },
    { number: 2, name: "第二世", persons: [] },
  ],
  allPersons: [PERSON],
  allRelationships: [RELATIONSHIP],
  totalPersons: 1,
  totalGenerations: 2,
  totalRelationships: 1,
};

const MINIMAL_DATA: TemplateData = {
  project: { name: "空项目", description: "无数据" },
  generations: [],
  allPersons: [],
  allRelationships: [],
  totalPersons: 0,
  totalGenerations: 0,
  totalRelationships: 0,
};

// ─── Template routing ───────────────────────────────────────────────────

describe("reactRenderer.render() template routing", () => {
  test('"generation" → generation template → title contains "世代族谱"', () => {
    const html = reactRenderer.render("generation", FULL_DATA);
    expect(html).toContain("世代族谱");
  });

  test('"modern" → modern template → title contains "家谱可视化"', () => {
    const html = reactRenderer.render("modern", FULL_DATA);
    expect(html).toContain("家谱可视化");
  });

  test("unknown template name → falls back to modern", () => {
    const htmlUnknown = reactRenderer.render("unknown", FULL_DATA);
    const htmlModern = reactRenderer.render("modern", FULL_DATA);
    expect(htmlUnknown).toContain("家谱可视化");
    expect(htmlUnknown).not.toContain("世代族谱");
    // The generated markup should differ from generation but match modern
    expect(htmlUnknown).toBe(htmlModern);
  });

  test('"generation" and "modern" produce different outputs', () => {
    const gen = reactRenderer.render("generation", FULL_DATA);
    const mod = reactRenderer.render("modern", FULL_DATA);
    expect(gen).not.toBe(mod);
  });
});

// ─── HTML structure ─────────────────────────────────────────────────────

describe("HTML output structure", () => {
  test("contains <html>, <head>, <body> tags", () => {
    const html = reactRenderer.render("modern", FULL_DATA);
    expect(html).toContain("<html");
    expect(html).toContain("<head>");
    expect(html).toContain("<body");
  });

  test("contains project name in the output", () => {
    const html = reactRenderer.render("generation", FULL_DATA);
    expect(html).toContain(PROJECT.name);
  });

  test("contains project name in <title> tag", () => {
    const html = reactRenderer.render("modern", FULL_DATA);
    expect(html).toMatch(/<title>.*张氏族谱.*<\/title>/);
  });
});

// ─── familyData JSON embedding ──────────────────────────────────────────

describe("familyData JSON embedding", () => {
  test("JSON includes total count fields", () => {
    const html = reactRenderer.render("modern", FULL_DATA);
    // The JSON is embedded as JSON.stringify(familyData) in a script/data element
    expect(html).toContain('"totalPersons":1');
    expect(html).toContain('"totalGenerations":2');
    expect(html).toContain('"totalRelationships":1');
  });

  test("JSON includes project name", () => {
    const html = reactRenderer.render("generation", FULL_DATA);
    expect(html).toContain('"name":"张氏族谱"');
  });
});

// ─── Minimal data ───────────────────────────────────────────────────────

describe("minimal TemplateData handling", () => {
  test("does not crash with empty generations / persons / relationships", () => {
    const html = reactRenderer.render("modern", MINIMAL_DATA);
    expect(html).toContain("<html");
    expect(html).toContain("空项目");
    expect(html).toContain('"totalPersons":0');
  });

  test("generation template also handles empty data", () => {
    const html = reactRenderer.render("generation", MINIMAL_DATA);
    expect(html).toContain("<html");
    expect(html).toContain("世代族谱");
  });
});
