import { describe, test, expect } from "bun:test";
import { RelationshipResolver } from "../src/relationship-resolver";
import type { ProjectData, GenerationData } from "../src/types";
import type { Person, Relationship } from "../src/models";

function makeProject(generations: GenerationData[]): ProjectData {
  return {
    generations,
    projectPath: "/fake/path",
    genealogyConfig: { project: { name: "test" } },
  };
}

function makePerson(id: string, name: string): Person {
  return { id, name };
}

function makeRel(type: string, fields: Record<string, string>): Relationship {
  return { type, ...fields } as unknown as Relationship;
}

describe("RelationshipResolver", () => {
  test("empty data returns empty result", () => {
    const resolver = new RelationshipResolver(makeProject([]));
    const result = resolver.resolveAllRelationships();
    expect(result.relationships.length).toBe(0);
    expect(result.warnings).toEqual([]);
  });

  test("parent-child → sibling inference", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("gen01_father", "父"),
        makePerson("gen02_son1", "子1"),
        makePerson("gen02_son2", "子2"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "gen01_father", child: "gen02_son1" }),
        makeRel("parent_child", { parent: "gen01_father", child: "gen02_son2" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();
    // Should have original 2 parent_child + 1 inferred sibling
    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings.length).toBeGreaterThanOrEqual(1);
  });

  test("adoption_out processing", () => {
    const gen: GenerationData = {
      number: 2,
      dirName: "gen02_test",
      generationName: "test",
      persons: [
        makePerson("gen01_bio_parent", "生父"),
        makePerson("gen01_adopt_parent", "养父"),
        makePerson("gen02_child", "孩子"),
      ],
      relationships: [
        makeRel("adoption_out", {
          biological_parent: "gen01_bio_parent",
          adoptive_parent: "gen01_adopt_parent",
          adoptive_child: "gen02_child",
        }),
        // Bio parent also has parent_child
        makeRel("parent_child", { parent: "gen01_bio_parent", child: "gen02_child" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();
    // Should not error, should have processed adoption
    expect(result.warnings.length).toBe(0);
  });

  test("invalid reference produces warning", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [makePerson("gen01_a", "张三")],
      relationships: [
        makeRel("parent_child", { parent: "gen01_MISSING", child: "gen01_a" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test("multi-generation data", () => {
    const gen1: GenerationData = {
      number: 1, dirName: "gen01_test", generationName: "第一世",
      persons: [makePerson("gen01_father", "父"), makePerson("gen01_mother", "母")],
      relationships: [makeRel("spouse", { person1: "gen01_father", person2: "gen01_mother" })],
    };
    const gen2: GenerationData = {
      number: 2, dirName: "gen02_test", generationName: "第二世",
      persons: [makePerson("gen02_son", "子")],
      relationships: [makeRel("parent_child", { parent: "gen01_father", child: "gen02_son" })],
    };
    const resolver = new RelationshipResolver(makeProject([gen1, gen2]));
    const result = resolver.resolveAllRelationships();
    expect(result.relationships.length).toBeGreaterThanOrEqual(2);
  });
});
