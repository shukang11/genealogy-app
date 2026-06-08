import { describe, test, expect } from "bun:test";
import type { GenerationData, ProjectData, GenerationMeta, GenealogyConfig } from "../src/types";
import type { Person, Relationship } from "../src/models";

describe("Types - structural integrity", () => {
  test("GenerationData has required fields", () => {
    const gd: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "第一世",
      persons: [],
      relationships: [],
    };
    expect(gd.number).toBe(1);
    expect(gd.dirName).toBe("gen01_test");
    expect(gd.generationName).toBe("第一世");
    expect(gd.persons).toEqual([]);
    expect(gd.relationships).toEqual([]);
  });

  test("GenerationData with optional fields", () => {
    const person: Person = { id: "gen01_test_001", name: "test" };
    const rel: Relationship = { type: "spouse", person1: "a", person2: "b" };
    const gd: GenerationData = {
      number: 2,
      dirName: "gen02_test",
      generationName: "第二世",
      character: "文",
      notes: "test notes",
      persons: [person],
      relationships: [rel],
    };
    expect(gd.character).toBe("文");
    expect(gd.notes).toBe("test notes");
    expect(gd.persons.length).toBe(1);
    expect(gd.relationships.length).toBe(1);
  });

  test("ProjectData structure", () => {
    const config: GenealogyConfig = {
      project: { name: "test" },
    };
    const pd: ProjectData = {
      generations: [],
      projectPath: "/tmp/test",
      genealogyConfig: config,
    };
    expect(pd.generations).toEqual([]);
    expect(pd.projectPath).toBe("/tmp/test");
    expect(pd.genealogyConfig.project.name).toBe("test");
  });

  test("GenerationMeta structure", () => {
    const meta: GenerationMeta = { generation_name: "第一世" };
    expect(meta.generation_name).toBe("第一世");
    const metaFull: GenerationMeta = {
      generation_name: "test",
      character: "文",
      notes: "notes",
    };
    expect(metaFull.character).toBe("文");
  });
});
