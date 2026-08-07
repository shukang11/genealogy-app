/**
 * Generator Tests
 *
 * Covers prepareTemplateData() dedup logic, generateAll() plugin orchestration,
 * setRenderer(), and edge cases. Uses shared helpers from ./helpers.ts.
 */

import { describe, test, expect } from "bun:test";
import { Generator } from "../src/generator";
import type {
  OutputPlugin,
  OutputFile,
  TemplateData,
} from "../src/types";
import { makePerson, makeRel, makeGen, makeProject } from "./helpers";

// ─── prepareTemplateData() — person dedup ───────────────────────────────

describe("prepareTemplateData() — person dedup", () => {
  test("same ID across 2 generations — latter overwrites former", () => {
    const p1 = makePerson("gen01_a_001", "张三", { birth_year: 1900 });
    const p2 = makePerson("gen01_a_001", "张三(更正)", { birth_year: 1905 });

    const gen1 = makeGen({ persons: [p1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [p2],
    });
    const generator = new Generator(makeProject([gen1, gen2]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(1);
    expect(data.allPersons[0].birth_year).toBe(1905);
    expect(data.allPersons[0].name).toBe("张三(更正)");
  });

  test("same ID across 3+ generations — last wins", () => {
    const p1 = makePerson("gen01_a_001", "v1");
    const p2 = makePerson("gen01_a_001", "v2");
    const p3 = makePerson("gen01_a_001", "v3");

    const gen1 = makeGen({ persons: [p1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [p2],
    });
    const gen3 = makeGen({
      number: 3,
      dirName: "gen03",
      generationName: "第三世",
      persons: [p3],
    });
    const generator = new Generator(makeProject([gen1, gen2, gen3]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(1);
    expect(data.allPersons[0].name).toBe("v3");
  });

  test("different IDs, same name — both kept (no name-based dedup)", () => {
    const p1 = makePerson("gen01_a_001", "张三");
    const p2 = makePerson("gen02_b_001", "张三");

    const gen1 = makeGen({ persons: [p1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [p2],
    });
    const generator = new Generator(makeProject([gen1, gen2]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(2);
    expect(data.totalPersons).toBe(2);
  });

  test("case-different IDs are distinct (no case-insensitive dedup)", () => {
    const p1 = makePerson("gen01_A_001", "Upper");
    const p2 = makePerson("gen01_a_001", "Lower");

    const gen1 = makeGen({ persons: [p1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [p2],
    });
    const generator = new Generator(makeProject([gen1, gen2]));
    const data = generator.prepareTemplateData();

    // IDs differ by case, Map uses strict equality → both kept
    expect(data.allPersons).toHaveLength(2);
  });
});

// ─── prepareTemplateData() — relationship dedup ────────────────────────

describe("prepareTemplateData() — relationship dedup", () => {
  test("same relationship across 2 generations — deduplicated", () => {
    const r1 = makeRel("parent_child", { parent: "gen01_f", child: "gen02_c" });
    const r2 = makeRel("parent_child", { parent: "gen01_f", child: "gen02_c" });

    const gen1 = makeGen({ relationships: [r1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      relationships: [r2],
    });
    const generator = new Generator(makeProject([gen1, gen2]));
    const data = generator.prepareTemplateData();

    expect(data.allRelationships).toHaveLength(1);
  });

  test("different relationship types do not collide in dedup key", () => {
    // parent_child has fields {parent, child}; spouse has {person1, person2}.
    // Their Object.values() strings differ AND rel.type prefix differs → distinct keys.
    const r1 = makeRel("parent_child", { parent: "p1", child: "c1" });
    const r2 = makeRel("spouse", { person1: "p1", person2: "c1" });

    const gen = makeGen({ relationships: [r1, r2] });
    const generator = new Generator(makeProject([gen]));
    const data = generator.prepareTemplateData();

    expect(data.allRelationships).toHaveLength(2);
  });

  test("notes field is part of relationship dedup key", () => {
    const r1 = makeRel("parent_child", {
      parent: "p1",
      child: "c1",
      notes: "some note",
    });
    const r2 = makeRel("parent_child", { parent: "p1", child: "c1" });

    const gen1 = makeGen({ relationships: [r1] });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      relationships: [r2],
    });
    const generator = new Generator(makeProject([gen1, gen2]));
    const data = generator.prepareTemplateData();

    // r1 key includes "some note"; r2 key does not → distinct → both kept
    expect(data.allRelationships).toHaveLength(2);
  });
});

// ─── prepareTemplateData() — edge cases ────────────────────────────────

describe("prepareTemplateData() — edge cases", () => {
  test("empty generations produces empty template data, no crash", () => {
    const generator = new Generator(makeProject([]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(0);
    expect(data.allRelationships).toHaveLength(0);
    expect(data.totalPersons).toBe(0);
    expect(data.totalGenerations).toBe(0);
    expect(data.totalRelationships).toBe(0);
  });

  test("single generation with one person and no relationships", () => {
    const p = makePerson("gen01_zhangsan_001", "张三");
    const gen = makeGen({ persons: [p] });
    const generator = new Generator(makeProject([gen]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(1);
    expect(data.allRelationships).toHaveLength(0);
    expect(data.totalPersons).toBe(1);
    expect(data.totalGenerations).toBe(1);
    expect(data.generations[0].number).toBe(1);
    expect(data.generations[0].name).toBe("test");
  });

  test("data with only relationships but no persons handles gracefully", () => {
    const r = makeRel("parent_child", { parent: "p1", child: "c1" });
    const gen = makeGen({ relationships: [r] });
    const generator = new Generator(makeProject([gen]));
    const data = generator.prepareTemplateData();

    expect(data.allPersons).toHaveLength(0);
    expect(data.allRelationships).toHaveLength(1);
    expect(data.totalPersons).toBe(0);
    expect(data.totalRelationships).toBe(1);
  });
});

// ─── generateAll() — plugin orchestration ──────────────────────────────

describe("generateAll()", () => {
  test("with 0 plugins returns empty array", async () => {
    const generator = new Generator(makeProject([]));
    const files = await generator.generateAll("/out");
    expect(files).toEqual([]);
  });

  test("with 1 plugin — plugin is called with correct data", async () => {
    const p = makePerson("gen01_zhangsan_001", "张三");
    const gen = makeGen({ persons: [p] });
    const generator = new Generator(makeProject([gen]));

    let capturedData: Record<string, unknown> = {};
    let capturedOpts: Record<string, unknown> = {};

    const plugin: OutputPlugin = {
      name: "test-plugin",
      description: "test plugin",
      async generate(data, options) {
        capturedData = data;
        capturedOpts = options;
        return { files: [{ path: "index.html", content: "<html></html>" }] };
      },
    };
    generator.registerPlugin(plugin);

    const files = await generator.generateAll("/out");
    expect(files).toHaveLength(1);
    expect(files[0].path).toBe("index.html");
    expect(capturedData).toHaveProperty("allPersons");
    expect((capturedData as TemplateData).allPersons).toHaveLength(1);
    expect(capturedOpts.outputDir).toBe("/out");
  });

  test("with 2 plugins — both are called", async () => {
    const generator = new Generator(makeProject([]));

    let p1Calls = 0;
    let p2Calls = 0;

    const p1: OutputPlugin = {
      name: "p1",
      description: "p1",
      async generate(_data, _options) {
        p1Calls++;
        return { files: [{ path: "a.html", content: "A" }] };
      },
    };
    const p2: OutputPlugin = {
      name: "p2",
      description: "p2",
      async generate(_data, _options) {
        p2Calls++;
        return { files: [{ path: "b.html", content: "B" }] };
      },
    };

    generator.registerPlugin(p1);
    generator.registerPlugin(p2);

    const files = await generator.generateAll("/out");
    expect(p1Calls).toBe(1);
    expect(p2Calls).toBe(1);
    expect(files).toHaveLength(2);
  });
});

// ─── setRenderer() ─────────────────────────────────────────────────────

describe("setRenderer()", () => {
  test("setting a renderer does not throw", () => {
    const generator = new Generator(makeProject([]));
    expect(() =>
      generator.setRenderer({
        render(_templateName: string, _data: TemplateData): string {
          return "";
        },
      }),
    ).not.toThrow();
  });
});

// ─── prepareTemplateData() — photos projection ──────────────────────────

describe("prepareTemplateData() — photos projection", () => {
  test("translates project-level photos to output-relative ./resources/ paths", () => {
    const p1 = makePerson("gen01_a_001", "甲", {
      photos: ["resources/abc.png", "plain.jpg"],
    });
    const gen1 = makeGen({ persons: [p1] });
    const generator = new Generator(makeProject([gen1]));
    const data = generator.prepareTemplateData();
    expect(data.allPersons[0].photos).toEqual(["./resources/abc.png", "plain.jpg"]);
  });

  test("leaves persons without photos as an empty list", () => {
    const p1 = makePerson("gen01_a_001", "甲");
    const gen1 = makeGen({ persons: [p1] });
    const generator = new Generator(makeProject([gen1]));
    const data = generator.prepareTemplateData();
    expect(data.allPersons[0].photos).toEqual([]);
  });
});
