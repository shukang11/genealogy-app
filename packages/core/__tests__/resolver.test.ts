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

  // ─── 复杂家庭场景 ───────────────────────────────────────────────

  test("多配偶+多子女: 所有子女互为sibling", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("father", "父"),
        makePerson("spouse_a", "妻A"),
        makePerson("spouse_b", "妻B"),
        makePerson("child_a1", "子女A1"),
        makePerson("child_a2", "子女A2"),
        makePerson("child_b1", "子女B1"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "father", child: "child_a1" }),
        makeRel("parent_child", { parent: "father", child: "child_a2" }),
        makeRel("parent_child", { parent: "father", child: "child_b1" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // 3 个子女共享同一父亲 → 3 对 sibling (C(3,2)=3)
    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings.length).toBe(3);

    // 父亲与任何子女之间不是 sibling
    const fatherAsSibling = siblings.filter(
      (r) => r.person1 === "father" || r.person2 === "father",
    );
    expect(fatherAsSibling.length).toBe(0);
  });

  test("三代同堂: sibling不跨代", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("grandpa", "祖父"),
        makePerson("father", "父"),
        makePerson("uncle", "叔"),
        makePerson("son", "子"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "grandpa", child: "father" }),
        makeRel("parent_child", { parent: "grandpa", child: "uncle" }),
        makeRel("parent_child", { parent: "father", child: "son" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    const siblings = result.relationships.filter((r) => r.type === "sibling");

    // 父 和 叔 是兄弟（共享祖父为父）
    const fatherUncle = siblings.filter(
      (r) =>
        (r.person1 === "father" && r.person2 === "uncle") ||
        (r.person1 === "uncle" && r.person2 === "father"),
    );
    expect(fatherUncle.length).toBe(1);

    // 父 和 子 不是兄弟（不同代）
    const fatherSon = siblings.filter(
      (r) =>
        (r.person1 === "father" && r.person2 === "son") ||
        (r.person1 === "son" && r.person2 === "father"),
    );
    expect(fatherSon.length).toBe(0);

    // 子 和 祖父 不是兄弟（隔了两代）
    const sonGrandpa = siblings.filter(
      (r) =>
        (r.person1 === "son" && r.person2 === "grandpa") ||
        (r.person1 === "grandpa" && r.person2 === "son"),
    );
    expect(sonGrandpa.length).toBe(0);
  });

  test("收养+亲生混合: 收养子女与亲生子女为sibling", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("dad", "父"),
        makePerson("bio_kid", "亲生子女"),
        makePerson("adopt_kid", "收养子女"),
      ],
      relationships: [
        makeRel("parent_child", { parent: "dad", child: "bio_kid" }),
        makeRel("parent_child", { parent: "dad", child: "adopt_kid" }),
        makeRel("adoption", { parent: "dad", child: "adopt_kid" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));

    // 不应抛异常
    let result: ReturnType<typeof resolver.resolveAllRelationships>;
    expect(() => {
      result = resolver.resolveAllRelationships();
    }).not.toThrow();

    // 收养子女与亲生子女通过共享父亲应推理出 sibling
    const siblings = result!.relationships.filter((r) => r.type === "sibling");
    const bioAdoptSibling = siblings.filter(
      (r) =>
        (r.person1 === "bio_kid" && r.person2 === "adopt_kid") ||
        (r.person1 === "adopt_kid" && r.person2 === "bio_kid"),
    );
    expect(bioAdoptSibling.length).toBe(1);
  });

  test("丧偶续弦: 多配偶间不为sibling", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("husband", "夫"),
        makePerson("first_wife", "原配"),
        makePerson("second_wife", "续弦"),
      ],
      relationships: [
        makeRel("spouse", { person1: "husband", person2: "first_wife" }),
        makeRel("spouse", { person1: "husband", person2: "second_wife" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // 原配和续弦之间没有 sibling 关系
    const siblings = result.relationships.filter((r) => r.type === "sibling");
    const wivesAsSiblings = siblings.filter(
      (r) =>
        (r.person1 === "first_wife" && r.person2 === "second_wife") ||
        (r.person1 === "second_wife" && r.person2 === "first_wife"),
    );
    expect(wivesAsSiblings.length).toBe(0);

    // 两个 spouse 关系都存在
    const spouses = result.relationships.filter((r) => r.type === "spouse");
    const husbFirst = spouses.filter(
      (r) =>
        (r.person1 === "husband" && r.person2 === "first_wife") ||
        (r.person1 === "first_wife" && r.person2 === "husband"),
    );
    const husbSecond = spouses.filter(
      (r) =>
        (r.person1 === "husband" && r.person2 === "second_wife") ||
        (r.person1 === "second_wife" && r.person2 === "husband"),
    );
    expect(husbFirst.length).toBe(1);
    expect(husbSecond.length).toBe(1);
  });

  test("关系引用不存在的人: 不崩溃且有warning", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [makePerson("p1", "张三")],
      relationships: [
        makeRel("parent_child", { parent: "p1", child: "GHOST" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));

    // 不应抛异常
    let result: ReturnType<typeof resolver.resolveAllRelationships>;
    expect(() => {
      result = resolver.resolveAllRelationships();
    }).not.toThrow();

    // 应产生 warning
    expect(result!.warnings.length).toBeGreaterThan(0);
  });

  test("只有配偶无子女: 不推理出sibling", () => {
    const gen: GenerationData = {
      number: 1,
      dirName: "gen01_test",
      generationName: "test",
      persons: [
        makePerson("husband", "夫"),
        makePerson("wife", "妻"),
      ],
      relationships: [
        makeRel("spouse", { person1: "husband", person2: "wife" }),
      ],
    };
    const resolver = new RelationshipResolver(makeProject([gen]));
    const result = resolver.resolveAllRelationships();

    // 没有 sibling 类型的关系
    const siblings = result.relationships.filter((r) => r.type === "sibling");
    expect(siblings.length).toBe(0);

    // 只有 1 个 spouse 关系
    const spouses = result.relationships.filter((r) => r.type === "spouse");
    expect(spouses.length).toBe(1);
  });
});
