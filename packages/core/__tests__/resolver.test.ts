import { describe, test, expect } from "bun:test";
import { RelationshipResolver } from "../src/relationship-resolver";
import { makePerson, makeRel, makeGen, makeProject } from "./helpers";

describe("RelationshipResolver", () => {
  // ─── Basic resolution ────────────────────────────────────────────────

  test("empty data returns empty result", () => {
    const resolver = new RelationshipResolver(makeProject([]));
    const result = resolver.resolveAllRelationships();

    expect(result.relationships).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  test("valid parent_child resolves without warnings", () => {
    const gen = makeGen({
      persons: [
        makePerson("p1", "Father"),
        makePerson("p2", "Child"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "p2" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings).toEqual([]);
    expect(result.relationships).toHaveLength(1);
    expect(result.relationships[0].type).toBe("parent_child");
  });

  test("warnings are collected for non-existent person IDs", () => {
    const gen = makeGen({
      persons: [makePerson("p1", "Exists")],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "GHOST" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings.length).toBeGreaterThanOrEqual(1);
    expect(result.warnings.some((w) => w.includes("GHOST"))).toBe(true);
  });

  // ─── Sibling inference ───────────────────────────────────────────────

  test("two children sharing one parent → sibling inferred", () => {
    const gen = makeGen({
      persons: [
        makePerson("father", "Father"),
        makePerson("child1", "Child1"),
        makePerson("child2", "Child2"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "father", child: "child1" }),
        makeRel("parent_child", { parent: "father", child: "child2" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(1);
    expect(siblings[0].person1).toBe("child1");
    expect(siblings[0].person2).toBe("child2");
    expect(siblings[0].notes).toContain("father");
  });

  test("two children sharing both parents → sibling inferred once (no duplicate)", () => {
    const gen = makeGen({
      persons: [
        makePerson("father", "Father"),
        makePerson("mother", "Mother"),
        makePerson("child1", "Child1"),
        makePerson("child2", "Child2"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "father", child: "child1" }),
        makeRel("parent_child", { parent: "father", child: "child2" }),
        makeRel("parent_child", { parent: "mother", child: "child1" }),
        makeRel("parent_child", { parent: "mother", child: "child2" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(1);
  });

  test("half-sibling: same father, different mothers → sibling inferred", () => {
    const gen = makeGen({
      persons: [
        makePerson("father", "Father"),
        makePerson("mother1", "Mother1"),
        makePerson("mother2", "Mother2"),
        makePerson("child1", "Child1"),
        makePerson("child2", "Child2"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "father", child: "child1" }),
        makeRel("parent_child", { parent: "father", child: "child2" }),
        makeRel("parent_child", { parent: "mother1", child: "child1" }),
        makeRel("parent_child", { parent: "mother2", child: "child2" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(1);
    // Half-siblings inferred via shared father
    expect(siblings[0].notes).toContain("father");
  });

  test("no shared parent → no siblings inferred", () => {
    const gen = makeGen({
      persons: [
        makePerson("p1", "Parent1"),
        makePerson("p2", "Parent2"),
        makePerson("c1", "Child1"),
        makePerson("c2", "Child2"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "c1" }),
        makeRel("parent_child", { parent: "p2", child: "c2" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(0);
  });

  test("three children sharing one parent → all pairwise siblings (C(3,2)=3)", () => {
    const gen = makeGen({
      persons: [
        makePerson("father", "Father"),
        makePerson("c1", "Child1"),
        makePerson("c2", "Child2"),
        makePerson("c3", "Child3"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "father", child: "c1" }),
        makeRel("parent_child", { parent: "father", child: "c2" }),
        makeRel("parent_child", { parent: "father", child: "c3" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(3);

    const childIds = ["c1", "c2", "c3"];
    for (let i = 0; i < childIds.length; i++) {
      for (let j = i + 1; j < childIds.length; j++) {
        const found = siblings.some(
          (r) =>
            (r.person1 === childIds[i] && r.person2 === childIds[j]) ||
            (r.person1 === childIds[j] && r.person2 === childIds[i]),
        );
        expect(found).toBe(true);
      }
    }
  });

  test("sibling inference does not cross generations", () => {
    const gen = makeGen({
      persons: [
        makePerson("grandpa", "Grandpa"),
        makePerson("father", "Father"),
        makePerson("uncle", "Uncle"),
        makePerson("son", "Son"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "grandpa", child: "father" }),
        makeRel("parent_child", { parent: "grandpa", child: "uncle" }),
        makeRel("parent_child", { parent: "father", child: "son" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");

    // father and uncle are siblings (share grandpa)
    const fatherUncle = siblings.filter(
      (r) =>
        (r.person1 === "father" && r.person2 === "uncle") ||
        (r.person1 === "uncle" && r.person2 === "father"),
    );
    expect(fatherUncle).toHaveLength(1);

    // father and son are NOT siblings (different generations)
    const fatherSon = siblings.filter(
      (r) =>
        (r.person1 === "father" && r.person2 === "son") ||
        (r.person1 === "son" && r.person2 === "father"),
    );
    expect(fatherSon).toHaveLength(0);

    // grandpa and son are NOT siblings
    const grandpaSon = siblings.filter(
      (r) =>
        (r.person1 === "grandpa" && r.person2 === "son") ||
        (r.person1 === "son" && r.person2 === "grandpa"),
    );
    expect(grandpaSon).toHaveLength(0);
  });

  // ─── Adoption processing ─────────────────────────────────────────────

  test("adoption_out: biological parent tagged and adoptive parent-child added", () => {
    const gen = makeGen({
      persons: [
        makePerson("bio", "Bio Parent"),
        makePerson("adopt", "Adoptive Parent"),
        makePerson("child", "Child"),
      ],
      relationships: [
        makeRel("parent_child", {
          parent: "bio",
          child: "child",
        }),
        makeRel("adoption_out", {
          biological_parent: "bio",
          adoptive_parent: "adopt",
          adoptive_child: "child",
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings).toEqual([]);

    // Original parent_child tagged with 出嗣 notice
    const bioRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "bio",
    );
    expect(bioRel).toBeDefined();
    expect(bioRel!.notes).toContain("出嗣");

    // New adoptive parent_child added
    const adoptRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "adopt",
    );
    expect(adoptRel).toBeDefined();
    expect(adoptRel!.notes).toContain("养父子");
    expect(adoptRel!.notes).toContain("bio");
  });

  test("chained adoption: child adopted by parent, parent adopted by grandparent", () => {
    const gen = makeGen({
      persons: [
        makePerson("gp_bio", "Grandparent Bio"),
        makePerson("gp_adopt", "Grandparent Adopt"),
        makePerson("p_bio", "Parent Bio"),
        makePerson("p_adopt", "Parent Adopt"),
        makePerson("child", "Child"),
      ],
      relationships: [
        makeRel("parent_child", {
          parent: "gp_bio",
          child: "p_bio",
        }),
        makeRel("adoption_out", {
          biological_parent: "gp_bio",
          adoptive_parent: "gp_adopt",
          adoptive_child: "p_bio",
        }),
        makeRel("parent_child", {
          parent: "p_bio",
          child: "child",
        }),
        makeRel("adoption_out", {
          biological_parent: "p_bio",
          adoptive_parent: "p_adopt",
          adoptive_child: "child",
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // No crashes, no warnings
    expect(result.warnings).toEqual([]);

    // Both adoptive parent-child links were added
    const gpAdoptRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "gp_adopt",
    );
    expect(gpAdoptRel).toBeDefined();
    expect(gpAdoptRel!.notes).toContain("gp_bio");

    const pAdoptRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "p_adopt",
    );
    expect(pAdoptRel).toBeDefined();
    expect(pAdoptRel!.notes).toContain("p_bio");

    // Both biological parent-child links are tagged
    const gpBioRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "gp_bio",
    );
    expect(gpBioRel!.notes).toContain("出嗣");

    const pBioRel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "p_bio",
    );
    expect(pBioRel!.notes).toContain("出嗣");
  });

  test("adoption_out missing adoptive_child → handled gracefully (no crash, no new parent_child)", () => {
    const gen = makeGen({
      persons: [
        makePerson("bio", "Bio Parent"),
        makePerson("adopt", "Adoptive Parent"),
      ],
      relationships: [
        makeRel("adoption_out", {
          biological_parent: "bio",
          adoptive_parent: "adopt",
          // adoptive_child intentionally omitted
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));

    let result: ReturnType<typeof resolver.resolveAllRelationships>;
    expect(() => {
      result = resolver.resolveAllRelationships();
    }).not.toThrow();

    // No new parent_child was added for the adoptive parent
    const adoptRels = result!.relationships.filter(
      (r) => r.type === "parent_child" && r.parent === "adopt",
    );
    expect(adoptRels).toHaveLength(0);
  });

  test("multiple adoption_out in same generation", () => {
    const gen = makeGen({
      persons: [
        makePerson("bio1", "Bio1"),
        makePerson("adopt1", "Adopt1"),
        makePerson("child1", "Child1"),
        makePerson("bio2", "Bio2"),
        makePerson("adopt2", "Adopt2"),
        makePerson("child2", "Child2"),
      ],
      relationships: [
        makeRel("parent_child", {
          parent: "bio1",
          child: "child1",
        }),
        makeRel("adoption_out", {
          biological_parent: "bio1",
          adoptive_parent: "adopt1",
          adoptive_child: "child1",
        }),
        makeRel("parent_child", {
          parent: "bio2",
          child: "child2",
        }),
        makeRel("adoption_out", {
          biological_parent: "bio2",
          adoptive_parent: "adopt2",
          adoptive_child: "child2",
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings).toEqual([]);

    // Both adoptive parents should have child links
    const adopt1Rel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "adopt1",
    );
    expect(adopt1Rel).toBeDefined();

    const adopt2Rel = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "adopt2",
    );
    expect(adopt2Rel).toBeDefined();
  });

  test("adoption_out + parent_child for same child: both biological and adoptive links present", () => {
    const gen = makeGen({
      persons: [
        makePerson("bio", "Bio Parent"),
        makePerson("adopt", "Adoptive Parent"),
        makePerson("child", "Child"),
      ],
      relationships: [
        makeRel("parent_child", {
          parent: "bio",
          child: "child",
        }),
        makeRel("adoption_out", {
          biological_parent: "bio",
          adoptive_parent: "adopt",
          adoptive_child: "child",
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // Both links exist
    const bioLink = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "bio",
    );
    expect(bioLink).toBeDefined();
    expect(bioLink!.notes).toContain("出嗣");

    const adoptLink = result.relationships.find(
      (r) => r.type === "parent_child" && r.parent === "adopt",
    );
    expect(adoptLink).toBeDefined();
    expect(adoptLink!.notes).toContain("养父子");
  });

  // ─── Validation ──────────────────────────────────────────────────────

  test("validateRelationshipRefs: all person IDs exist → no warnings", () => {
    const gen = makeGen({
      persons: [
        makePerson("a", "Person A"),
        makePerson("b", "Person B"),
        makePerson("c", "Person C"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "a", child: "b" }),
        makeRel("spouse", { person1: "a", person2: "c" }),
        makeRel("sibling", { person1: "b", person2: "c" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings).toEqual([]);
  });

  test("validateRelationshipRefs: non-existent ID in parent_child → warning", () => {
    const gen = makeGen({
      persons: [makePerson("p1", "Exists")],
      relationships: [
        makeRel("parent_child", { parent: "MISSING", child: "p1" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings.length).toBeGreaterThanOrEqual(1);
    expect(result.warnings.some((w) => w.includes("MISSING"))).toBe(true);
  });

  test("validateRelationshipRefs: non-existent IDs across multiple relationship types", () => {
    const gen = makeGen({
      persons: [makePerson("p1", "Person"), makePerson("p2", "Person2")],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "GHOST_A" }),
        makeRel("spouse", { person1: "p1", person2: "GHOST_B" }),
        makeRel("adoption", { parent: "p1", child: "GHOST_C" }),
        makeRel("adoption_out", {
          biological_parent: "GHOST_D",
          adoptive_parent: "p1",
        }),
        makeRel("sibling", { person1: "p2", person2: "GHOST_E" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // At least 5 warnings for 5 invalid references
    expect(result.warnings.length).toBeGreaterThanOrEqual(5);
  });

  // ─── Edge cases ──────────────────────────────────────────────────────

  test("self-referencing parent_child does not crash", () => {
    const gen = makeGen({
      persons: [makePerson("p1", "Self")],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "p1" }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen]));

    let result: ReturnType<typeof resolver.resolveAllRelationships>;
    expect(() => {
      result = resolver.resolveAllRelationships();
    }).not.toThrow();

    // Self-reference kept (not sibling-inferred since only 1 child in group)
    const siblings = result!.relationships.filter((r) => r.type === "sibling");
    expect(siblings).toHaveLength(0);
  });

  test("multi-generation data resolves without warnings", () => {
    const gen1 = makeGen({
      number: 1,
      dirName: "gen01",
      generationName: "第一世",
      persons: [makePerson("gen01_father", "Father")],
      relationships: [],
    });
    const gen2 = makeGen({
      number: 2,
      dirName: "gen02",
      generationName: "第二世",
      persons: [makePerson("gen02_son", "Son")],
      relationships: [
        makeRel("parent_child", {
          parent: "gen01_father",
          child: "gen02_son",
        }),
      ],
    });
    const resolver = new RelationshipResolver(makeProject([gen1, gen2]));
    const result = resolver.resolveAllRelationships();

    expect(result.warnings).toEqual([]);
    expect(result.relationships.length).toBeGreaterThanOrEqual(1);
  });
});
