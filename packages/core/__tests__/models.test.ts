import { describe, test, expect } from "bun:test";
import { PersonSchema, RelationshipSchema } from "../src/models";

// =============================================================================
// PersonSchema
// =============================================================================

describe("PersonSchema", () => {
  // ── Valid ─────────────────────────────────────────────────────────────────

  test("accepts minimal person with only required fields (id + name)", () => {
    const person = PersonSchema.parse({
      id: "gen01_test_001",
      name: "测试人物",
    });
    expect(person.id).toBe("gen01_test_001");
    expect(person.name).toBe("测试人物");
    expect(person.gender).toBeUndefined();
    expect(person.birth_year).toBeUndefined();
    expect(person.death_year).toBeUndefined();
    expect(person.story).toBeUndefined();
    expect(person.photos).toBeUndefined();
    expect(person.courtesy_name).toBeUndefined();
    expect(person.birth_order).toBeUndefined();
    expect(person.birth_order_text).toBeUndefined();
  });

  test("accepts person with all optional fields populated", () => {
    const person = PersonSchema.parse({
      id: "gen01_full_001",
      name: "完整人物",
      gender: "male",
      birth_year: 1900,
      death_year: 1980,
      story: "一段生平故事",
      photos: ["photo1.jpg", "photo2.jpg"],
      courtesy_name: "字某",
      birth_order: 1,
      birth_order_text: "长子",
    });
    expect(person.gender).toBe("male");
    expect(person.birth_year).toBe(1900);
    expect(person.death_year).toBe(1980);
    expect(person.story).toBe("一段生平故事");
    expect(person.photos).toEqual(["photo1.jpg", "photo2.jpg"]);
    expect(person.courtesy_name).toBe("字某");
    expect(person.birth_order).toBe(1);
    expect(person.birth_order_text).toBe("长子");
  });

  test("birth_year respects .min(1).max(9999) boundaries", () => {
    // Valid at extremes
    const low = PersonSchema.parse({ id: "gen01_test_001", name: "测试", birth_year: 1 });
    expect(low.birth_year).toBe(1);
    const high = PersonSchema.parse({ id: "gen01_test_001", name: "测试", birth_year: 9999 });
    expect(high.birth_year).toBe(9999);

    // Invalid below/above
    expect(() => PersonSchema.parse({ id: "gen01_test_001", name: "测试", birth_year: 0 })).toThrow();
    expect(() => PersonSchema.parse({ id: "gen01_test_001", name: "测试", birth_year: -1 })).toThrow();
    expect(() => PersonSchema.parse({ id: "gen01_test_001", name: "测试", birth_year: 10000 })).toThrow();
  });

  test("accepts geneal_ prefix id format", () => {
    const person = PersonSchema.parse({
      id: "geneal_01_ancestor_xyz",
      name: "测试",
    });
    expect(person.id).toBe("geneal_01_ancestor_xyz");
  });

  // ── Adversarial: death_year vs birth_year ────────────────────────────────

  test("rejects death_year equal to birth_year via superRefine", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "测试",
        birth_year: 1900,
        death_year: 1900,
      }),
    ).toThrow(/去世年份.*不能早于或等于出生年份/);
  });

  test("rejects death_year before birth_year via superRefine", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "测试",
        birth_year: 1980,
        death_year: 1900,
      }),
    ).toThrow(/去世年份.*不能早于或等于出生年份/);
  });

  // ── Adversarial: name ────────────────────────────────────────────────────

  test("rejects empty string name", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "",
      }),
    ).toThrow();
  });

  test("accepts extremely long name (1000 chars) — no maxLength constraint", () => {
    const longName = "a".repeat(1000);
    const person = PersonSchema.parse({
      id: "gen01_test_001",
      name: longName,
    });
    expect(person.name).toBe(longName);
    expect(person.name).toHaveLength(1000);
  });

  // ── Adversarial: id ──────────────────────────────────────────────────────

  test("rejects id 'abc' (invalid format)", () => {
    expect(() =>
      PersonSchema.parse({ id: "abc", name: "测试" }),
    ).toThrow(/ID格式无效/);
  });

  test("rejects id 'gen01_' (incomplete — missing name and sequence)", () => {
    expect(() =>
      PersonSchema.parse({ id: "gen01_", name: "测试" }),
    ).toThrow(/ID格式无效/);
  });

  test("rejects empty id string", () => {
    expect(() =>
      PersonSchema.parse({ id: "", name: "测试" }),
    ).toThrow("ID不能为空");
  });

  // ── Adversarial: gender ──────────────────────────────────────────────────

  test("rejects invalid gender value", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "测试",
        gender: "unknown",
      }),
    ).toThrow("性别必须是 male 或 female");
  });
});

// =============================================================================
// RelationshipSchema
// =============================================================================

describe("RelationshipSchema", () => {
  // ── Valid: all 5 discriminated union types ───────────────────────────────

  test("accepts valid parent_child relationship", () => {
    const rel = RelationshipSchema.parse({
      type: "parent_child",
      parent: "gen01_father_001",
      child: "gen02_son_001",
    });
    expect(rel.type).toBe("parent_child");
    expect(rel.parent).toBe("gen01_father_001");
    expect(rel.child).toBe("gen02_son_001");
  });

  test("accepts valid spouse relationship", () => {
    const rel = RelationshipSchema.parse({
      type: "spouse",
      person1: "gen01_husband_001",
      person2: "gen01_wife_001",
    });
    expect(rel.type).toBe("spouse");
    expect(rel.person1).toBe("gen01_husband_001");
    expect(rel.person2).toBe("gen01_wife_001");
  });

  test("accepts valid adoption relationship", () => {
    const rel = RelationshipSchema.parse({
      type: "adoption",
      parent: "gen01_adopter_001",
      child: "gen02_adopted_001",
    });
    expect(rel.type).toBe("adoption");
    expect(rel.parent).toBe("gen01_adopter_001");
    expect(rel.child).toBe("gen02_adopted_001");
  });

  test("accepts valid adoption_out relationship", () => {
    const rel = RelationshipSchema.parse({
      type: "adoption_out",
      biological_parent: "gen02_bio_parent_001",
      adoptive_parent: "gen02_adopt_parent_001",
      adoptive_child: "gen03_child_001",
    });
    expect(rel.type).toBe("adoption_out");
    expect(rel.biological_parent).toBe("gen02_bio_parent_001");
    expect(rel.adoptive_parent).toBe("gen02_adopt_parent_001");
    expect(rel.adoptive_child).toBe("gen03_child_001");
  });

  test("accepts valid sibling relationship", () => {
    const rel = RelationshipSchema.parse({
      type: "sibling",
      person1: "gen02_brother_001",
      person2: "gen02_sister_001",
    });
    expect(rel.type).toBe("sibling");
    expect(rel.person1).toBe("gen02_brother_001");
    expect(rel.person2).toBe("gen02_sister_001");
  });

  // ── Adversarial: parent_child ────────────────────────────────────────────

  test("rejects parent_child missing child via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "parent_child",
        parent: "gen01_parent_001",
      }),
    ).toThrow("亲子关系必须指定parent和child");
  });

  test("rejects parent_child missing parent (Zod required field)", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "parent_child",
        child: "gen02_child_001",
      }),
    ).toThrow();
  });

  // ── Adversarial: spouse ──────────────────────────────────────────────────

  test("rejects spouse with person1 === person2 via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "spouse",
        person1: "gen01_person_001",
        person2: "gen01_person_001",
      }),
    ).toThrow("配偶关系的两个人物不能相同");
  });

  test("rejects spouse missing person2 (Zod required field)", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "spouse",
        person1: "gen01_person_001",
      }),
    ).toThrow();
  });

  // ── Adversarial: adoption ────────────────────────────────────────────────

  test("rejects adoption missing child via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "adoption",
        parent: "gen01_adopter_001",
      }),
    ).toThrow("收养关系必须指定parent和child");
  });

  test("rejects adoption missing parent (Zod required field)", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "adoption",
        child: "gen02_child_001",
      }),
    ).toThrow();
  });

  // ── Adversarial: adoption_out ────────────────────────────────────────────

  test("rejects adoption_out missing biological_parent via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "adoption_out",
        adoptive_parent: "gen02_adopt_001",
        adoptive_child: "gen03_child_001",
      }),
    ).toThrow();
  });

  test("rejects adoption_out missing adoptive_child via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "adoption_out",
        biological_parent: "gen02_bio_001",
        adoptive_parent: "gen02_adopt_001",
      }),
    ).toThrow();
  });

  // ── Adversarial: sibling ─────────────────────────────────────────────────

  test("rejects sibling missing person2 via superRefine", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "sibling",
        person1: "gen02_brother_001",
      }),
    ).toThrow();
  });

  // ── Discriminated union ──────────────────────────────────────────────────

  test("rejects unknown discriminated union type", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "unknown_type",
      }),
    ).toThrow("Invalid discriminator value");
  });
});
