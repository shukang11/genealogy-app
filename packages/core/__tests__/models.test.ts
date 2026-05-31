import { describe, test, expect } from "bun:test";
import { PersonSchema, RelationshipSchema } from "../src/models";

describe("TestBasicModels", () => {
  test("test_person_creation_valid", () => {
    const person = PersonSchema.parse({
      id: "gen01_test_001",
      name: "测试人物",
      gender: "male",
      birth_year: 1900,
    });
    expect(person.id).toBe("gen01_test_001");
    expect(person.name).toBe("测试人物");
    expect(person.gender).toBe("male");
    expect(person.birth_year).toBe(1900);
    expect(person.death_year).toBeUndefined();
  });

  test("test_person_creation_invalid_gender", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "测试人物",
        gender: "无效性别",
      }),
    ).toThrow("性别必须是 male 或 female");
  });

  test("test_relationship_creation_parent_child", () => {
    const rel = RelationshipSchema.parse({
      type: "parent_child",
      parent: "gen01_father_001",
      child: "gen02_son_001",
    });
    expect(rel.type).toBe("parent_child");
    expect(rel.parent).toBe("gen01_father_001");
    expect(rel.child).toBe("gen02_son_001");
  });

  test("test_relationship_creation_spouse", () => {
    const rel = RelationshipSchema.parse({
      type: "spouse",
      person1: "gen01_husband_001",
      person2: "gen01_wife_001",
    });
    expect(rel.type).toBe("spouse");
    expect(rel.person1).toBe("gen01_husband_001");
    expect(rel.person2).toBe("gen01_wife_001");
  });

  test("test_relationship_creation_adoption_out", () => {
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

  test("test_relationship_validation_parent_child_missing_fields", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "parent_child",
        parent: "gen01_parent_001",
        // missing child field
      }),
    ).toThrow("亲子关系必须指定parent和child");
  });

  test("test_relationship_validation_spouse_same_person", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "spouse",
        person1: "gen01_person_001",
        person2: "gen01_person_001", // same person
      }),
    ).toThrow("配偶关系的两个人物不能相同");
  });

  test("test_relationship_validation_adoption_out_missing_fields", () => {
    expect(() =>
      RelationshipSchema.parse({
        type: "adoption_out",
        biological_parent: "gen02_bio_parent_001",
        adoptive_parent: "gen02_adopt_parent_001",
        // missing adoptive_child field
      }),
    ).toThrow("出嗣关系必须指定biological_parent、adoptive_parent和adoptive_child");
  });
});

describe("TestIDValidation", () => {
  test("test_valid_id_formats", () => {
    const validIds = [
      "gen01_始祖_001",
      "gen12_文昇_001",
      "gen03_守荣_123",
    ];

    for (const validId of validIds) {
      const person = PersonSchema.parse({ id: validId, name: "测试" });
      expect(person.id).toBe(validId);
    }
  });

  test("test_invalid_id_formats", () => {
    const invalidIds: [string, string][] = [
      ["invalid_format", "ID格式无效（必须为 genXX_name_XXX 或 geneal_XX_name_xxx）"],
      ["gen_missing_number_001", "ID格式无效（必须为 genXX_name_XXX 或 geneal_XX_name_xxx）"],
      ["gen01_missing_sequence", "ID格式无效（必须为 genXX_name_XXX 或 geneal_XX_name_xxx）"],
      ["", "ID不能为空"],
    ];

    for (const [invalidId, expectedMsg] of invalidIds) {
      expect(() => PersonSchema.parse({ id: invalidId, name: "测试" })).toThrow(expectedMsg);
    }
  });
});

describe("TestYearValidation", () => {
  test("test_valid_years", () => {
    const person = PersonSchema.parse({
      id: "gen01_test_001",
      name: "测试人物",
      birth_year: 1900,
      death_year: 1980,
    });
    expect(person.birth_year).toBe(1900);
    expect(person.death_year).toBe(1980);
  });

  test("test_invalid_death_before_birth", () => {
    expect(() =>
      PersonSchema.parse({
        id: "gen01_test_001",
        name: "测试人物",
        birth_year: 1980,
        death_year: 1900, // death year before birth year
      }),
    ).toThrow(/去世年份.*不能早于或等于出生年份/);
  });
});
