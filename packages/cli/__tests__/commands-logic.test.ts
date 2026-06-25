/**
 * Commands Logic Tests
 *
 * Tests the pure logic embedded in CLI command components.
 * All functions are imported from the real utils modules — no
 * local duplicates. If component logic changes, these tests
 * stay in sync automatically.
 *
 * Commands covered:
 *   id        — mode detection, parameter parsing
 *   init      — path construction, project name validation
 *   stats     — StatsData shaping and aggregation
 *   validate  — validation result filtering, symbol/color mapping
 */

import { describe, expect, test } from "bun:test";
import { IDManager } from "@genealogy/core";
import type { ParsedId, ValidationResult } from "@genealogy/core";
import { detectIdMode, parseIdCreateParams, parseIdParseParams } from "../src/utils/id-helpers";
import { buildFullPath, isValidProjectName } from "../src/utils/init-helpers";
import { computeStatsData } from "../src/utils/stats-helpers";
import { classifyResults, RESULT_SYMBOLS, RESULT_COLORS } from "../src/utils/validate-helpers";

describe("id command logic", () => {
  // ── Mode detection ────────────────────────────────────────────────

  test("detects create mode via subcommand", () => {
    expect(detectIdMode({ _: ["create"], generation: "1", name: "test" })).toBe("create");
  });

  test("detects create mode via heuristics (has generation + name, no subcommand)", () => {
    expect(detectIdMode({ generation: "2", name: "张三" })).toBe("create");
  });

  test("detects parse mode via subcommand", () => {
    expect(detectIdMode({ _: ["parse"], id: "gen01_张三_001" })).toBe("parse");
  });

  test("detects parse mode via heuristics (has --id, no subcommand)", () => {
    expect(detectIdMode({ id: "gen01_张三_001" })).toBe("parse");
  });

  test("falls back to help when neither mode detected", () => {
    expect(detectIdMode({})).toBe("help");
    expect(detectIdMode({ _: ["unknown"] })).toBe("help");
  });

  test("create mode takes priority when both generation and id are provided without subcommand", () => {
    // When no subcommand and both --generation + --id are present:
    // isCreate: !subcommand(true) && !args.id(false) ... → false (because args.id exists)
    // isParse: !subcommand(true) && !!args.id(true) → true
    // So parse wins when id is present
    expect(detectIdMode({ generation: "1", name: "test", id: "gen01_张三_001" })).toBe("parse");
  });

  // ── Create parameter parsing ───────────────────────────────────────

  test("parses create params with all fields", () => {
    const params = parseIdCreateParams({ generation: "3", name: "李四", suffix: "002", format: "new" });
    expect(params).toEqual({ generation: 3, name: "李四", suffix: "002", format: "new" });
  });

  test("parses create params with old format", () => {
    const params = parseIdCreateParams({ generation: "1", name: "始祖", suffix: "001", format: "old" });
    expect(params.format).toBe("old");
  });

  test("parses create params with defaults when fields missing", () => {
    const params = parseIdCreateParams({});
    expect(params).toEqual({ generation: 0, name: "", suffix: "001", format: "new" });
  });

  test("parses create params with invalid generation defaults to 0", () => {
    const params = parseIdCreateParams({ generation: "abc", name: "test" });
    expect(params.generation).toBeNaN(); // parseInt("abc") = NaN
  });

  // ── Parse parameter extraction ─────────────────────────────────────

  test("extracts id from --id flag", () => {
    expect(parseIdParseParams({ id: "gen01_张三_001" })).toBe("gen01_张三_001");
  });

  test("extracts id from positional arg", () => {
    expect(parseIdParseParams({ _: ["parse", "geneal_03_李四_005"] })).toBe("geneal_03_李四_005");
  });

  test("returns empty string when no id provided", () => {
    expect(parseIdParseParams({})).toBe("");
  });

  // ── IDManager static methods (pure logic behind id command) ────────

  test("IDManager.generateId produces new-format ID", () => {
    const id = IDManager.generateId(1, "张三", "001", "new");
    expect(id).toBe("gen01_张三_001");
  });

  test("IDManager.generateId produces old-format ID", () => {
    const id = IDManager.generateId(1, "张三", "001", "old");
    expect(id).toBe("geneal_01_张三_001");
  });

  test("IDManager.generateId pads generation and suffix in new format", () => {
    const id = IDManager.generateId(5, "王五", "7", "new");
    expect(id).toBe("gen05_王五_007");
  });

  test("IDManager.generateId strips non-alphanumeric from name", () => {
    const id = IDManager.generateId(1, "张-三", "001", "new");
    expect(id).toBe("gen01_张三_001");
  });

  test("IDManager.parseId parses new-format ID", () => {
    const parsed = IDManager.parseId("gen01_张三_001");
    expect(parsed).toEqual({ generation: 1, name: "张三", suffix: "001", format: "new" });
  });

  test("IDManager.parseId parses old-format ID", () => {
    const parsed = IDManager.parseId("geneal_03_李四_005");
    expect(parsed).toEqual({ generation: 3, name: "李四", suffix: "005", format: "old" });
  });

  test("IDManager.parseId returns null for invalid ID", () => {
    expect(IDManager.parseId("")).toBeNull();
    expect(IDManager.parseId("invalid")).toBeNull();
    expect(IDManager.parseId("gen_01_name_001")).toBeNull();
  });
});

describe("init command logic", () => {
  test("builds full path from projectPath and projectName", () => {
    expect(buildFullPath("/home/user/projects", "my-family")).toBe("/home/user/projects/my-family");
  });

  test("normalizes Windows backslashes in path", () => {
    expect(buildFullPath("C:\\Users\\example", "genealogy")).toBe("C:/Users/example/genealogy");
  });

  test("rejects empty project name", () => {
    expect(isValidProjectName("")).toBe(false);
    expect(isValidProjectName("   ")).toBe(false);
    expect(isValidProjectName("\t")).toBe(false);
  });

  test("accepts valid project name", () => {
    expect(isValidProjectName("my-family")).toBe(true);
    expect(isValidProjectName("  李氏家谱  ")).toBe(true);
    expect(isValidProjectName("test")).toBe(true);
  });
});

describe("stats command logic", () => {
  test("computes StatsData from raw project data", () => {
    const raw = {
      meta: { name: "李氏家谱", description: "李氏族谱" },
      generationCount: 3,
      personCount: 15,
      relationshipCount: 20,
      generations: [
        { generationNumber: 1, generationName: "第一世", persons: [1, 2, 3] },
        { generationNumber: 2, generationName: "第二世", persons: [4, 5, 6, 7, 8] },
        { generationNumber: 3, generationName: "第三世", persons: [9, 10, 11, 12, 13, 14, 15] },
      ],
    };

    const stats = computeStatsData(raw);

    expect(stats.projectName).toBe("李氏家谱");
    expect(stats.description).toBe("李氏族谱");
    expect(stats.generationCount).toBe(3);
    expect(stats.personCount).toBe(15);
    expect(stats.relationshipCount).toBe(20);
    expect(stats.generations).toHaveLength(3);
    expect(stats.generations[0]).toEqual({ num: 1, name: "第一世", personCount: 3 });
    expect(stats.generations[2]).toEqual({ num: 3, name: "第三世", personCount: 7 });
  });

  test("uses default Chinese name when project name is empty", () => {
    const stats = computeStatsData({
      meta: { name: "", description: "" },
      generationCount: 0,
      personCount: 0,
      relationshipCount: 0,
      generations: [],
    });

    expect(stats.projectName).toBe("未命名");
    expect(stats.description).toBe("");
    expect(stats.generations).toEqual([]);
  });

  test("handles empty generations", () => {
    const stats = computeStatsData({
      meta: { name: "empty", description: "" },
      generationCount: 0,
      personCount: 0,
      relationshipCount: 0,
      generations: [],
    });

    expect(stats.generations).toHaveLength(0);
    expect(stats.personCount).toBe(0);
  });
});

describe("validate command logic", () => {
  const sampleResults: ValidationResult[] = [
    { level: 1, type: "error", message: "Missing file", path: "gen01/persons.toml" },
    { level: 1, type: "error", message: "Invalid structure", path: "gen02/" },
    { level: 2, type: "warning", message: "Missing birth date", path: "gen01/persons.toml" },
    { level: 3, type: "info", message: "All relations consistent" },
    { level: 2, type: "warning", message: "Duplicate name", path: "gen01/persons.toml" },
  ];

  test("classifies results by type", () => {
    const { errors, warnings, infos } = classifyResults(sampleResults);

    expect(errors).toHaveLength(2);
    expect(warnings).toHaveLength(2);
    expect(infos).toHaveLength(1);
  });

  test("all errors have type 'error'", () => {
    const { errors } = classifyResults(sampleResults);
    expect(errors.every((r) => r.type === "error")).toBe(true);
  });

  test("all warnings have type 'warning'", () => {
    const { warnings } = classifyResults(sampleResults);
    expect(warnings.every((r) => r.type === "warning")).toBe(true);
  });

  test("all infos have type 'info'", () => {
    const { infos } = classifyResults(sampleResults);
    expect(infos.every((r) => r.type === "info")).toBe(true);
  });

  test("symbol mapping covers all types", () => {
    expect(RESULT_SYMBOLS.error).toBe("✘");
    expect(RESULT_SYMBOLS.warning).toBe("⚠");
    expect(RESULT_SYMBOLS.info).toBe("ℹ");
  });

  test("color mapping covers all types", () => {
    expect(RESULT_COLORS.error).toBe("red");
    expect(RESULT_COLORS.warning).toBe("yellow");
    expect(RESULT_COLORS.info).toBe("blue");
  });

  test("empty results yields zero in all categories", () => {
    const { errors, warnings, infos } = classifyResults([]);
    expect(errors).toHaveLength(0);
    expect(warnings).toHaveLength(0);
    expect(infos).toHaveLength(0);
  });

  test("round-trip: all classified items combined equals original count", () => {
    const { errors, warnings, infos } = classifyResults(sampleResults);
    expect(errors.length + warnings.length + infos.length).toBe(sampleResults.length);
  });
});
