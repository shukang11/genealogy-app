import { describe, test, expect } from "bun:test";
import { IDManager } from "../src/id-manager";

// =============================================================================
// generateId() – static method
// =============================================================================

describe("generateId", () => {
  // --- old format ---
  test("old format: geneal_{gen}_{name}_{suffix}, generation padded to 2 digits", () => {
    expect(IDManager.generateId(1, "张三", "main", "old")).toBe(
      "geneal_01_张三_main",
    );
    expect(IDManager.generateId(12, "李四", "second", "old")).toBe(
      "geneal_12_李四_second",
    );
    expect(IDManager.generateId(5, "测试", "primary", "old")).toBe(
      "geneal_05_测试_primary",
    );
  });

  // --- new format: numeric suffix gets zero-padded to 3 digits ---
  test("new format: gen{gen}_{name}_{paddedSuffix} – numeric suffix padded to 3 digits", () => {
    // single-digit → padded
    expect(IDManager.generateId(1, "张三", "1", "new")).toBe("gen01_张三_001");
    // two-digit → padded
    expect(IDManager.generateId(10, "李四", "12", "new")).toBe("gen10_李四_012");
    // three-digit → unchanged
    expect(IDManager.generateId(1, "王五", "123", "new")).toBe("gen01_王五_123");
    // zero → padded
    expect(IDManager.generateId(1, "赵六", "0", "new")).toBe("gen01_赵六_000");
    // maximal values
    expect(IDManager.generateId(99, "某人", "999", "new")).toBe(
      "gen99_某人_999",
    );
  });

  // --- new format: non-numeric suffix kept as-is ---
  test("new format: non-numeric suffix is NOT padded", () => {
    expect(IDManager.generateId(2, "张三", "abc", "new")).toBe(
      "gen02_张三_abc",
    );
    expect(IDManager.generateId(3, "李四", "x1", "new")).toBe("gen03_李四_x1");
  });

  // --- unicode / edge cases ---
  test("unicode name (Chinese characters) preserved", () => {
    expect(IDManager.generateId(1, "诸葛亮", "1", "new")).toBe(
      "gen01_诸葛亮_001",
    );
  });

  test("name with spaces – spaces stripped by regex", () => {
    // Regex /[^a-zA-Z\u4e00-\u9fff]/g strips spaces
    expect(IDManager.generateId(1, "张 三", "1", "new")).toBe("gen01_张三_001");
    expect(IDManager.generateId(1, "John Doe", "1", "new")).toBe(
      "gen01_JohnDoe_001",
    );
  });

  test("name with emoji – emoji stripped by regex (current behaviour)", () => {
    // Emoji characters are not in [a-zA-Z\u4e00-\u9fff], so they get stripped
    expect(IDManager.generateId(1, "张😀三", "1", "new")).toBe("gen01_张三_001");
  });

  test("name with special/punctuation characters – stripped", () => {
    expect(IDManager.generateId(1, "张@三#", "main", "old")).toBe(
      "geneal_01_张三_main",
    );
    expect(IDManager.generateId(1, "test-user", "1", "new")).toBe(
      "gen01_testuser_001",
    );
    expect(IDManager.generateId(1, "a.b$c", "5", "new")).toBe("gen01_abc_005");
  });

  test("name-only stripping – entirely stripped name still produces valid ID", () => {
    // All characters stripped → empty cleanName
    const id = IDManager.generateId(1, "@#$%", "1", "new");
    expect(id).toBe("gen01__001");
  });
});

// =============================================================================
// parseId() – static method
// =============================================================================

describe("parseId", () => {
  // --- valid new format ---
  test("valid new format IDs (table-driven)", () => {
    const cases = [
      { id: "gen01_张三_001", gen: 1, name: "张三", suffix: "001" },
      { id: "gen12_文昇_123", gen: 12, name: "文昇", suffix: "123" },
      { id: "gen99_test_999", gen: 99, name: "test", suffix: "999" },
      { id: "gen01_a_001", gen: 1, name: "a", suffix: "001" },
      { id: "gen05_诸葛亮_042", gen: 5, name: "诸葛亮", suffix: "042" },
    ];

    for (const { id, gen, name, suffix } of cases) {
      const result = IDManager.parseId(id);
      expect(result, `parseId("${id}")`).not.toBeNull();
      expect(result!.generation, `generation for "${id}"`).toBe(gen);
      expect(result!.name, `name for "${id}"`).toBe(name);
      expect(result!.suffix, `suffix for "${id}"`).toBe(suffix);
      expect(result!.format, `format for "${id}"`).toBe("new");
    }
  });

  // --- valid old format ---
  test("valid old format IDs (table-driven)", () => {
    const cases = [
      {
        id: "geneal_01_张三_main",
        gen: 1,
        name: "张三",
        suffix: "main",
      },
      {
        id: "geneal_12_李四_second",
        gen: 12,
        name: "李四",
        suffix: "second",
      },
      {
        id: "geneal_05_test_abc123",
        gen: 5,
        name: "test",
        suffix: "abc123",
      },
      { id: "geneal_01_a_x", gen: 1, name: "a", suffix: "x" },
    ];

    for (const { id, gen, name, suffix } of cases) {
      const result = IDManager.parseId(id);
      expect(result, `parseId("${id}")`).not.toBeNull();
      expect(result!.generation, `generation for "${id}"`).toBe(gen);
      expect(result!.name, `name for "${id}"`).toBe(name);
      expect(result!.suffix, `suffix for "${id}"`).toBe(suffix);
      expect(result!.format, `format for "${id}"`).toBe("old");
    }
  });

  // --- invalid formats (table-driven) ---
  test("invalid format IDs → null (table-driven)", () => {
    const invalidIds = [
      // completely wrong
      "invalid_format",
      "not_an_id",
      "gene_01_name_001",
      // empty / blank
      "",
      // missing components in new format
      "gen_missing_number_001",
      "gen01_missing_sequence",
      "gen01__empty_name_001",
      // wrong prefix
      "genx01_name_001",
      "genealogy_01_name_001",
      // underscores in wrong places
      "gen01_name",
      "gen01_name_001_extra",
      // new-format ID with non-numeric suffix (parseId requires numeric)
      "gen01_name_abc",
      // old-format: empty parts
      "geneal_01__suffix",
      // empty string edge
      "",
    ];

    for (const invalidId of invalidIds) {
      expect(
        IDManager.parseId(invalidId),
        `parseId(${JSON.stringify(invalidId)})`,
      ).toBeNull();
    }
  });

  // --- edge: very long string must not crash ---
  test("very long string (10000 chars) → null, no crash", () => {
    const longId = "gen01_a_001" + "x".repeat(10000);
    const result = IDManager.parseId(longId);
    expect(result).toBeNull();
  });

  // --- edge: minimum valid ID ---
  test("minimum valid ID: gen01_a_001", () => {
    const result = IDManager.parseId("gen01_a_001");
    expect(result).not.toBeNull();
    expect(result!.generation).toBe(1);
    expect(result!.name).toBe("a");
    expect(result!.suffix).toBe("001");
    expect(result!.format).toBe("new");
  });

  // --- edge: name containing regex-special characters ---
  test("IDs with regex-special characters in name parse correctly", () => {
    // The name part is matched by [^_]+ which handles dots, stars etc.
    // Only underscores are prohibited in the name segment.
    const result1 = IDManager.parseId("gen01_a.b_001");
    expect(result1).not.toBeNull();
    expect(result1!.name).toBe("a.b");

    const result2 = IDManager.parseId("gen01_a*b_001");
    expect(result2).not.toBeNull();
    expect(result2!.name).toBe("a*b");
  });

  // --- edge: generation=0 (valid number, zero-padded) ---
  test("generation zero is parsed correctly", () => {
    const result = IDManager.parseId("gen00_name_001");
    expect(result).not.toBeNull();
    expect(result!.generation).toBe(0);
    expect(result!.name).toBe("name");
    expect(result!.format).toBe("new");
  });

  // --- edge: falsy input ---
  test("falsy input returns null", () => {
    expect(IDManager.parseId("" as any)).toBeNull();
  });
});

// =============================================================================
// isValidId() – instance method (delegates to parseId)
// =============================================================================

describe("isValidId", () => {
  const manager = new IDManager("/tmp/test_is_valid");

  test("valid IDs → true (table-driven)", () => {
    const validIds = [
      "gen01_张三_001",
      "geneal_01_张三_main",
      "gen12_文昇_123",
      "gen99_test_999",
      "geneal_05_name_suffix",
    ];

    for (const id of validIds) {
      expect(manager.isValidId(id), `isValidId("${id}")`).toBe(true);
    }
  });

  test("invalid IDs → false (table-driven)", () => {
    const invalidIds = [
      "invalid_id",
      "",
      "gen01_missing_seq",
      "gen01__empty_name_001",
      "not_even_close",
    ];

    for (const id of invalidIds) {
      expect(manager.isValidId(id), `isValidId("${id}")`).toBe(false);
    }
  });
});

// =============================================================================
// registerId() – instance method
// =============================================================================

describe("registerId", () => {
  const manager = new IDManager("/tmp/test_register");

  test("register new valid ID → true", () => {
    const result = manager.registerId(
      "gen01_张三_001",
      1,
      "/tmp/test_register/gen1.toml",
    );
    expect(result).toBe(true);
    expect(manager.checkIdExists("gen01_张三_001")).toBe(true);
  });

  test("register same ID again → false (no duplicates)", () => {
    manager.registerId("gen01_李四_001", 1, "/tmp/test_register/gen1.toml");
    const duplicate = manager.registerId(
      "gen01_李四_001",
      1,
      "/tmp/test_register/gen1b.toml",
    );
    expect(duplicate).toBe(false);
  });

  test("register invalid ID → false", () => {
    expect(
      manager.registerId("invalid_id", 1, "/tmp/test_register/bad.toml"),
    ).toBe(false);
    expect(
      manager.registerId("", 1, "/tmp/test_register/empty.toml"),
    ).toBe(false);
    expect(
      manager.registerId(
        "gen01__empty_name_001",
        1,
        "/tmp/test_register/bad.toml",
      ),
    ).toBe(false);
  });
});

// =============================================================================
// checkIdExists() – instance method
// =============================================================================

describe("checkIdExists", () => {
  const manager = new IDManager("/tmp/test_check");

  test("non-registered ID → false", () => {
    expect(manager.checkIdExists("gen01_不存在_001")).toBe(false);
  });

  test("registered ID → true", () => {
    manager.registerId("gen01_张三_001", 1, "/tmp/test_check/gen1.toml");
    expect(manager.checkIdExists("gen01_张三_001")).toBe(true);
  });

  test("empty string → false", () => {
    expect(manager.checkIdExists("")).toBe(false);
  });
});

// =============================================================================
// getIdInfo() – instance method
// =============================================================================

describe("getIdInfo", () => {
  const manager = new IDManager("/tmp/test_info");

  test("non-existent ID → null", () => {
    expect(manager.getIdInfo("gen01_不存在_001")).toBeNull();
  });

  test("registered ID → full IdInfo", () => {
    const filePath = "/tmp/test_info/gen1.toml";
    manager.registerId("gen01_张三_001", 1, filePath);

    const info = manager.getIdInfo("gen01_张三_001");
    expect(info).not.toBeNull();
    expect(info!.generation).toBe(1);
    expect(info!.filePath).toBe(filePath);
    expect(info!.parsed.name).toBe("张三");
    expect(info!.parsed.suffix).toBe("001");
    expect(info!.parsed.format).toBe("new");
  });
});

// =============================================================================
// findIdsByGeneration() – instance method
// =============================================================================

describe("findIdsByGeneration", () => {
  const manager = new IDManager("/tmp/test_find_gen");

  test("returns empty array when no IDs registered", () => {
    expect(manager.findIdsByGeneration(1)).toEqual([]);
  });

  test("returns IDs grouped by generation", () => {
    manager.registerId("gen01_张一_001", 1, "/tmp/test_find_gen/g1.toml");
    manager.registerId("gen01_张二_001", 1, "/tmp/test_find_gen/g1.toml");
    manager.registerId("gen02_张三_001", 2, "/tmp/test_find_gen/g2.toml");

    const gen1 = manager.findIdsByGeneration(1);
    expect(gen1.length).toBe(2);
    expect(gen1).toContain("gen01_张一_001");
    expect(gen1).toContain("gen01_张二_001");

    const gen2 = manager.findIdsByGeneration(2);
    expect(gen2.length).toBe(1);
    expect(gen2).toContain("gen02_张三_001");

    const gen99 = manager.findIdsByGeneration(99);
    expect(gen99.length).toBe(0);
  });
});

// =============================================================================
// findIdsByName() – instance method
// =============================================================================

describe("findIdsByName", () => {
  const manager = new IDManager("/tmp/test_find_name");

  test("returns empty array when no IDs registered", () => {
    expect(manager.findIdsByName("任何人")).toEqual([]);
  });

  test("returns IDs grouped by name across generations", () => {
    manager.registerId(
      "gen01_张三_001",
      1,
      "/tmp/test_find_name/gen1.toml",
    );
    manager.registerId(
      "gen02_张三_001",
      2,
      "/tmp/test_find_name/gen2.toml",
    );
    manager.registerId(
      "gen01_李四_001",
      1,
      "/tmp/test_find_name/gen1.toml",
    );

    const zhangsan = manager.findIdsByName("张三");
    expect(zhangsan.length).toBe(2);
    expect(zhangsan).toContain("gen01_张三_001");
    expect(zhangsan).toContain("gen02_张三_001");

    const lisi = manager.findIdsByName("李四");
    expect(lisi.length).toBe(1);
    expect(lisi).toContain("gen01_李四_001");

    const nonexistent = manager.findIdsByName("不存在");
    expect(nonexistent.length).toBe(0);
  });
});

// =============================================================================
// suggestUniqueId() – instance method
// =============================================================================

describe("suggestUniqueId", () => {
  const manager = new IDManager("/tmp/test_suggest");

  test("returns base ID when not yet registered", () => {
    const suggested = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested).toBe("geneal_01_张三_main");
  });

  test("appends counter suffix when base ID is taken", () => {
    manager.registerId("geneal_01_张三_main", 1, "/tmp/test_suggest/g1.toml");

    const suggested2 = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested2).toBe("geneal_01_张三_main1");

    manager.registerId(suggested2, 1, "/tmp/test_suggest/g1b.toml");

    const suggested3 = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested3).toBe("geneal_01_张三_main2");
  });
});

// =============================================================================
// validateCrossReferences() – instance method
// =============================================================================

describe("validateCrossReferences", () => {
  const manager = new IDManager("/tmp/test_validate");

  test("no errors when all referenced IDs exist", () => {
    manager.registerId(
      "gen01_父亲_001",
      1,
      "/tmp/test_validate/gen1.toml",
    );
    manager.registerId(
      "gen02_儿子_001",
      2,
      "/tmp/test_validate/gen2.toml",
    );

    const rels = [
      { parent: "gen01_父亲_001", child: "gen02_儿子_001" },
      { person1: "gen01_父亲_001", person2: "gen02_儿子_001" },
    ];

    expect(manager.validateCrossReferences(rels)).toEqual([]);
  });

  test("returns errors for non-existent parent/child/person IDs", () => {
    manager.registerId(
      "gen01_父亲_001",
      1,
      "/tmp/test_validate/gen1.toml",
    );
    manager.registerId(
      "gen02_儿子_001",
      2,
      "/tmp/test_validate/gen2.toml",
    );

    const rels = [
      { parent: "gen01_不存在_001", child: "gen02_儿子_001" },
      { parent: "gen01_父亲_001", child: "gen02_不存在_001" },
      { person1: "gen01_不存在1_001", person2: "gen01_不存在2_001" },
    ];

    const errors = manager.validateCrossReferences(rels);
    expect(errors.length).toBe(4);
    expect(errors.some((e: string) => e.includes("引用的父亲ID不存在"))).toBe(
      true,
    );
    expect(errors.some((e: string) => e.includes("引用的子女ID不存在"))).toBe(
      true,
    );
    expect(errors.some((e: string) => e.includes("引用的人物ID不存在"))).toBe(
      true,
    );
  });

  test("empty relationships array → no errors", () => {
    expect(manager.validateCrossReferences([])).toEqual([]);
  });
});

// =============================================================================
// exportRegistry() – instance method (was previously untested)
// =============================================================================

describe("exportRegistry", () => {
  test("empty registry → correct empty structure", () => {
    const manager = new IDManager("/tmp/test_export_empty");
    const exported = manager.exportRegistry();

    expect(exported.totalIds).toBe(0);
    expect(exported.byGeneration).toEqual({});
    expect(exported.registry).toEqual({});
  });

  test("populated registry → contains registered data", () => {
    const manager = new IDManager("/tmp/test_export_populated");

    manager.registerId("gen01_张一_001", 1, "/tmp/test_export/gen1.toml");
    manager.registerId("gen01_张二_001", 1, "/tmp/test_export/gen1.toml");
    manager.registerId("gen02_张三_001", 2, "/tmp/test_export/gen2.toml");

    const exported = manager.exportRegistry();

    // totalIds
    expect(exported.totalIds).toBe(3);

    // byGeneration
    expect(exported.byGeneration).toBeDefined();
    expect(exported.byGeneration["1"]).toBeDefined();
    expect(exported.byGeneration["2"]).toBeDefined();
    expect(exported.byGeneration["1"].length).toBe(2);
    expect(exported.byGeneration["2"].length).toBe(1);
    expect(exported.byGeneration["1"]).toContain("gen01_张一_001");
    expect(exported.byGeneration["1"]).toContain("gen01_张二_001");
    expect(exported.byGeneration["2"]).toContain("gen02_张三_001");

    // registry
    expect(exported.registry).toBeDefined();
    expect(Object.keys(exported.registry).length).toBe(3);

    const entry1 = exported.registry["gen01_张一_001"];
    expect(entry1).toBeDefined();
    expect(entry1.generation).toBe(1);
    expect(entry1.filePath).toBe("/tmp/test_export/gen1.toml");
    expect(entry1.parsed.name).toBe("张一");
    expect(entry1.parsed.suffix).toBe("001");
    expect(entry1.parsed.format).toBe("new");
  });

  test("exportRegistry structure: totalIds, byGeneration, registry fields present", () => {
    const manager = new IDManager("/tmp/test_export_structure");
    manager.registerId("gen01_test_001", 1, "/tmp/test_export/s.toml");

    const exported = manager.exportRegistry();

    // Verify all three top-level keys exist
    expect(exported).toHaveProperty("totalIds");
    expect(exported).toHaveProperty("byGeneration");
    expect(exported).toHaveProperty("registry");
    expect(typeof exported.totalIds).toBe("number");
    expect(typeof exported.byGeneration).toBe("object");
    expect(typeof exported.registry).toBe("object");
  });

  test("multiple generations → correct byGeneration grouping", () => {
    const manager = new IDManager("/tmp/test_export_multi");

    manager.registerId("gen01_a_001", 1, "/tmp/a.toml");
    manager.registerId("gen02_b_001", 2, "/tmp/b.toml");
    manager.registerId("gen03_c_001", 3, "/tmp/c.toml");
    manager.registerId("gen03_d_001", 3, "/tmp/d.toml");

    const exported = manager.exportRegistry();

    expect(exported.totalIds).toBe(4);
    expect(exported.byGeneration["1"].length).toBe(1);
    expect(exported.byGeneration["2"].length).toBe(1);
    expect(exported.byGeneration["3"].length).toBe(2);
  });

  test("IDs with same generation and different names → correct grouping", () => {
    const manager = new IDManager("/tmp/test_export_same_gen");

    manager.registerId("gen01_abc_001", 1, "/tmp/a.toml");
    manager.registerId("gen01_def_002", 1, "/tmp/b.toml");

    const exported = manager.exportRegistry();

    expect(exported.byGeneration["1"].length).toBe(2);
    expect(Object.keys(exported.registry).length).toBe(2);
  });
});
