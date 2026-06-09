import { describe, test, expect } from "bun:test";
import { Generator } from "../src/generator";
import type { ProjectData, GenerationData } from "../src/types";
import type { Person, Relationship } from "../src/models";

/** Helper: build a minimal ProjectData for Generator construction. */
function makeProjectData(generations: GenerationData[]): ProjectData {
  return {
    generations,
    projectPath: "/tmp/test",
    genealogyConfig: { project: { name: "Test Project" } },
  };
}

describe("Generator._prepareTemplateData() - dedup logic", () => {
  // ─── Test 1: same ID across generations → latter wins ─────────────────────
  test("same ID across generations — latter overwrites former", () => {
    const person1: Person = {
      id: "gen01_a_001",
      name: "张三",
      birth_year: 1900,
    };
    const person2: Person = {
      id: "gen01_a_001",
      name: "张三(更正)",
      birth_year: 1905,
    };

    const gen01: GenerationData = {
      number: 1,
      dirName: "gen01",
      generationName: "第一世",
      persons: [person1],
      relationships: [],
    };
    const gen02: GenerationData = {
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [person2],
      relationships: [],
    };

    const generator = new Generator(makeProjectData([gen01, gen02]));
    const data = (generator as any)._prepareTemplateData();

    expect(data.allPersons.length).toBe(1);
    expect(data.allPersons[0].birth_year).toBe(1905);
    expect(data.allPersons[0].name).toBe("张三(更正)");
  });

  // ─── Test 2: different IDs, same name → both kept ─────────────────────────
  test("different IDs with same name — both kept (no name-based dedup)", () => {
    const person1: Person = {
      id: "gen01_a_001",
      name: "张三",
    };
    const person2: Person = {
      id: "gen02_b_001",
      name: "张三",
    };

    const gen01: GenerationData = {
      number: 1,
      dirName: "gen01",
      generationName: "第一世",
      persons: [person1],
      relationships: [],
    };
    const gen02: GenerationData = {
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [person2],
      relationships: [],
    };

    const generator = new Generator(makeProjectData([gen01, gen02]));
    const data = (generator as any)._prepareTemplateData();

    expect(data.allPersons.length).toBe(2);
    expect(data.totalPersons).toBe(2);
  });

  // ─── Test 3: identical relationship across gens → deduplicated ────────────
  test("same relationship across generations — kept only once", () => {
    const rel1: Relationship = {
      type: "parent_child",
      parent: "gen01_f",
      child: "gen02_c",
    };
    const rel2: Relationship = {
      type: "parent_child",
      parent: "gen01_f",
      child: "gen02_c",
    };

    const gen01: GenerationData = {
      number: 1,
      dirName: "gen01",
      generationName: "第一世",
      persons: [],
      relationships: [rel1],
    };
    const gen02: GenerationData = {
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [],
      relationships: [rel2],
    };

    const generator = new Generator(makeProjectData([gen01, gen02]));
    const data = (generator as any)._prepareTemplateData();

    expect(data.allRelationships.length).toBe(1);
  });

  // ─── Test 4: notes field affects relationship dedup key ───────────────────
  test("notes field is part of relationship dedup key", () => {
    const rel1: Relationship = {
      type: "parent_child",
      parent: "gen01_f",
      child: "gen02_c",
      notes: "some note",
    };
    const rel2: Relationship = {
      type: "parent_child",
      parent: "gen01_f",
      child: "gen02_c",
    };

    const gen01: GenerationData = {
      number: 1,
      dirName: "gen01",
      generationName: "第一世",
      persons: [],
      relationships: [rel1],
    };
    const gen02: GenerationData = {
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [],
      relationships: [rel2],
    };

    const generator = new Generator(makeProjectData([gen01, gen02]));
    const data = (generator as any)._prepareTemplateData();

    // notes is a string field, so it is included in the dedup key.
    // rel1 key includes "some note", rel2 key does not → different keys → both kept.
    expect(data.allRelationships.length).toBe(2);
  });

  // ─── Test 5: empty input does not crash ───────────────────────────────────
  test("empty generations array does not crash", () => {
    const generator = new Generator(makeProjectData([]));
    const data = (generator as any)._prepareTemplateData();

    expect(data.allPersons.length).toBe(0);
    expect(data.allRelationships.length).toBe(0);
    expect(data.totalPersons).toBe(0);
    expect(data.totalGenerations).toBe(0);
  });
});
