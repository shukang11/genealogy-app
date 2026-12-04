import { describe, test, expect } from "bun:test";
import { PersonSchema } from "../src/models";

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
