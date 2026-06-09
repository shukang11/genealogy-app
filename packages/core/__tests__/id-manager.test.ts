import { describe, test, expect, beforeEach } from "bun:test";
import { IDManager } from "../src/id-manager";

describe("TestIDManager", () => {
  test("test_generate_id_old_format", () => {
    let idStr = IDManager.generateId(1, "张三", "main", "old");
    expect(idStr).toBe("geneal_01_张三_main");

    idStr = IDManager.generateId(12, "李四", "second", "old");
    expect(idStr).toBe("geneal_12_李四_second");
  });

  test("test_generate_id_new_format", () => {
    let idStr = IDManager.generateId(1, "张三", "1", "new");
    expect(idStr).toBe("gen01_张三_001");

    idStr = IDManager.generateId(10, "李四", "123", "new");
    expect(idStr).toBe("gen10_李四_123");
  });

  test("test_parse_id_new_format", () => {
    let result = IDManager.parseId("gen01_张三_001");
    expect(result).not.toBeNull();
    expect(result!.generation).toBe(1);
    expect(result!.name).toBe("张三");
    expect(result!.suffix).toBe("001");
    expect(result!.format).toBe("new");

    result = IDManager.parseId("gen12_文昇_123");
    expect(result).not.toBeNull();
    expect(result!.generation).toBe(12);
    expect(result!.name).toBe("文昇");
    expect(result!.suffix).toBe("123");
  });

  test("test_parse_id_old_format", () => {
    const result = IDManager.parseId("geneal_01_张三_main");
    expect(result).not.toBeNull();
    expect(result!.generation).toBe(1);
    expect(result!.name).toBe("张三");
    expect(result!.suffix).toBe("main");
    expect(result!.format).toBe("old");
  });

  test("test_parse_id_invalid_formats", () => {
    const invalidIds = [
      "invalid_format",
      "gen_missing_number_001",
      "gen01_missing_sequence",
      "",
      "gen01__empty_name_001",
    ];

    for (const invalidId of invalidIds) {
      const result = IDManager.parseId(invalidId);
      expect(result).toBeNull();
    }
  });

  test("test_is_valid_id", () => {
    const manager = new IDManager("/tmp/test_project");

    // Valid IDs
    expect(manager.isValidId("gen01_张三_001")).toBe(true);
    expect(manager.isValidId("geneal_01_张三_main")).toBe(true);
    expect(manager.isValidId("gen12_文昇_123")).toBe(true);

    // Invalid IDs
    expect(manager.isValidId("invalid_id")).toBe(false);
    expect(manager.isValidId("")).toBe(false);
    expect(manager.isValidId("gen01_missing_seq")).toBe(false);
  });

  test("test_register_id", () => {
    const manager = new IDManager("/tmp/test_project");

    // Register new ID
    const result = manager.registerId("gen01_张三_001", 1, "/tmp/test_project/test.toml");
    expect(result).toBe(true);
    expect(manager.checkIdExists("gen01_张三_001")).toBe(true);

    // Duplicate registration
    const result2 = manager.registerId("gen01_张三_001", 1, "/tmp/test_project/test2.toml");
    expect(result2).toBe(false);
  });

  test("test_check_id_exists", () => {
    const manager = new IDManager("/tmp/test_project");

    // Non-existent ID
    expect(manager.checkIdExists("gen01_不存在_001")).toBe(false);

    // Register and check
    manager.registerId("gen01_张三_001", 1, "/tmp/test_project/test.toml");
    expect(manager.checkIdExists("gen01_张三_001")).toBe(true);
  });

  test("test_get_id_info", () => {
    const manager = new IDManager("/tmp/test_project");

    // Non-existent ID
    const info = manager.getIdInfo("gen01_不存在_001");
    expect(info).toBeNull();

    // Register and get info
    const testFile = "/tmp/test_project/test.toml";
    manager.registerId("gen01_张三_001", 1, testFile);
    const info2 = manager.getIdInfo("gen01_张三_001");

    expect(info2).not.toBeNull();
    expect(info2!.generation).toBe(1);
    expect(info2!.filePath).toBe(testFile);
    expect(info2!.parsed.name).toBe("张三");
  });

  test("test_find_ids_by_generation", () => {
    const manager = new IDManager("/tmp/test_project");

    // Register multiple IDs
    manager.registerId("gen01_张一_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen01_张二_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen02_张三_001", 2, "/tmp/test_project/gen2.toml");

    // Find generation 1 IDs
    const gen1Ids = manager.findIdsByGeneration(1);
    expect(gen1Ids.length).toBe(2);
    expect(gen1Ids).toContain("gen01_张一_001");
    expect(gen1Ids).toContain("gen01_张二_001");

    // Find generation 2 IDs
    const gen2Ids = manager.findIdsByGeneration(2);
    expect(gen2Ids.length).toBe(1);
    expect(gen2Ids).toContain("gen02_张三_001");

    // Find non-existent generation
    const gen99Ids = manager.findIdsByGeneration(99);
    expect(gen99Ids.length).toBe(0);
  });

  test("test_find_ids_by_name", () => {
    const manager = new IDManager("/tmp/test_project");

    // Register IDs with same name
    manager.registerId("gen01_张三_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen02_张三_001", 2, "/tmp/test_project/gen2.toml");
    manager.registerId("gen01_李四_001", 1, "/tmp/test_project/gen1.toml");

    // Find IDs with name "张三"
    const zhangsanIds = manager.findIdsByName("张三");
    expect(zhangsanIds.length).toBe(2);
    expect(zhangsanIds).toContain("gen01_张三_001");
    expect(zhangsanIds).toContain("gen02_张三_001");

    // Find IDs with name "李四"
    const lisiIds = manager.findIdsByName("李四");
    expect(lisiIds.length).toBe(1);
    expect(lisiIds).toContain("gen01_李四_001");

    // Find non-existent name
    const nonexistentIds = manager.findIdsByName("不存在");
    expect(nonexistentIds.length).toBe(0);
  });

  test("test_suggest_unique_id", () => {
    const manager = new IDManager("/tmp/test_project");

    // First suggestion should return base ID
    const suggested = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested).toBe("geneal_01_张三_main");

    // Register this ID
    manager.registerId(suggested, 1, "/tmp/test_project/test.toml");

    // Second suggestion should return ID with numeric suffix
    const suggested2 = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested2).toBe("geneal_01_张三_main1");

    // Register second ID
    manager.registerId(suggested2, 1, "/tmp/test_project/test.toml");

    // Third suggestion
    const suggested3 = manager.suggestUniqueId(1, "张三", "main");
    expect(suggested3).toBe("geneal_01_张三_main2");
  });

  test("test_validate_cross_references", () => {
    const manager = new IDManager("/tmp/test_project");

    // Register some IDs
    manager.registerId("gen01_父亲_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen02_儿子_001", 2, "/tmp/test_project/gen2.toml");

    // Valid relationships
    const validRelationships = [
      { parent: "gen01_父亲_001", child: "gen02_儿子_001" },
      { person1: "gen01_父亲_001", person2: "gen02_儿子_001" },
    ];

    const errors = manager.validateCrossReferences(validRelationships);
    expect(errors.length).toBe(0);

    // Invalid relationships (referencing non-existent IDs)
    const invalidRelationships = [
      { parent: "gen01_不存在_001", child: "gen02_儿子_001" },
      { parent: "gen01_父亲_001", child: "gen02_不存在_001" },
      { person1: "gen01_不存在1_001", person2: "gen01_不存在2_001" },
    ];

    const errors2 = manager.validateCrossReferences(invalidRelationships);
    expect(errors2.length).toBe(4); // Should have 4 errors
    expect(errors2.some((e: string) => e.includes("引用的父亲ID不存在"))).toBe(true);
    expect(errors2.some((e: string) => e.includes("引用的子女ID不存在"))).toBe(true);
    expect(errors2.some((e: string) => e.includes("引用的人物ID不存在"))).toBe(true);
  });

  test("test_export_registry", () => {
    const manager = new IDManager("/tmp/test_project");

    // Register some IDs
    manager.registerId("gen01_张一_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen01_张二_001", 1, "/tmp/test_project/gen1.toml");
    manager.registerId("gen02_张三_001", 2, "/tmp/test_project/gen2.toml");

    const registry = manager.exportRegistry();

    expect(registry.totalIds).toBe(3);
    expect(registry.byGeneration["1"]).toBeDefined();
    expect(registry.byGeneration["2"]).toBeDefined();
    expect(registry.byGeneration["1"].length).toBe(2);
    expect(registry.byGeneration["2"].length).toBe(1);

    expect(registry.registry).toBeDefined();
    expect(registry.registry["gen01_张一_001"]).toBeDefined();
  });

  test("test_edge_cases", () => {
    const manager = new IDManager("/tmp/test_project");

    // Test special character cleaning
    const idWithSpecial = IDManager.generateId(1, "张@三#", "main", "old");
    expect(idWithSpecial).toBe("geneal_01_张三_main");

    // Test large generation number
    const largeGenId = IDManager.generateId(99, "测试", "main", "old");
    expect(largeGenId.startsWith("geneal_99_")).toBe(true);

    // Test empty registry operations
    expect(manager.findIdsByGeneration(1).length).toBe(0);
    expect(manager.findIdsByName("任何人").length).toBe(0);
    expect(manager.getIdInfo("任何ID")).toBeNull();
  });

  test("generateId with minimal generation number", () => {
    const id = IDManager.generateId(1, "张三", "1", "new");
    expect(id).toBe("gen01_张三_001");
  });

  test("generateId with maximal generation number", () => {
    const id = IDManager.generateId(99, "李四", "999", "new");
    expect(id).toBe("gen99_李四_999");
  });

  test("generateId with single-digit suffix filling", () => {
    const id = IDManager.generateId(5, "王五", "0", "new");
    expect(id).toMatch(/^gen\d{2}_[\u4e00-\u9fff]+_\d+$/);
  });

  test("registerId returns false for duplicate ID", () => {
    const manager = new IDManager("/tmp/test_project");
    manager.registerId("gen01_张三_001", 1, "/tmp/test.toml");
    const result = manager.registerId("gen01_张三_001", 1, "/tmp/test2.toml");
    expect(result).toBe(false);
  });
});
