import { describe, test, expect, afterAll } from "bun:test";
import { Validator } from "../src/validator";
import type { ValidationResult } from "../src/types";
import type { Person, Relationship } from "../src/models";
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { makePerson, makeRel, makeGen, makeProject } from "./helpers";

// ── Constants ───────────────────────────────────────────────────────────────

const FIXTURE_DIR = join(import.meta.dir, "__fixtures__");

/** Severity order for result ordering assertions (mirrors SEVERITY_ORDER in validator.ts). */
const TYPE_ORDER: Record<ValidationResult["type"], number> = {
  error: 0,
  warning: 1,
  info: 2,
};

// ── Temp dir management ─────────────────────────────────────────────────────

const tempDirs: string[] = [];

afterAll(() => {
  for (const d of tempDirs) {
    try {
      if (existsSync(d)) rmSync(d, { recursive: true, force: true });
    } catch {
      /* best-effort cleanup */
    }
  }
});

/** Create a disposable temp directory tracked for cleanup. */
function makeTempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "genealogy-test-"));
  tempDirs.push(d);
  return d;
}

/** Create a minimal valid project directory (genealogy.yaml + gen01_test/persons.toml). */
function makeValidProjectDir(): string {
  const d = makeTempDir();
  writeFileSync(join(d, "genealogy.yaml"), 'project:\n  name: "test"\n');
  const genDir = join(d, "gen01_test");
  mkdirSync(genDir);
  writeFileSync(join(genDir, "persons.toml"), "");
  return d;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Assert results are ordered by severity (errors first, then warnings, then info). */
function expectOrderedBySeverity(results: ValidationResult[]): void {
  for (let i = 1; i < results.length; i++) {
    const prev = TYPE_ORDER[results[i - 1].type];
    const curr = TYPE_ORDER[results[i].type];
    expect(curr).toBeGreaterThanOrEqual(prev);
  }
}

/** Extract results for a specific level. */
function levelResults(results: ValidationResult[], level: number): ValidationResult[] {
  return results.filter((r) => r.level === level);
}

// ═══════════════════════════════════════════════════════════════════════════════
// L1: Project Structure
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — L1 project structure", () => {
  test("valid project with fixture data → no L1 errors", () => {
    const v = new Validator(
      makeProject([makeGen({ number: 1, dirName: "gen01_test" })], FIXTURE_DIR),
    );
    const results = v.validateProject();
    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");

    expect(l1Errors.length).toBe(0);
  });

  test("missing genealogy.yaml → L1 error", () => {
    const d = makeTempDir(); // bare dir, no genealogy.yaml
    const v = new Validator(makeProject([makeGen()], d));
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    expect(l1Errors.length).toBeGreaterThanOrEqual(1);
    expect(l1Errors.some((r) => r.message.includes("genealogy.yaml"))).toBe(true);
  });

  test("empty generations array → L1 error", () => {
    const v = new Validator(makeProject([], FIXTURE_DIR));
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    expect(l1Errors.length).toBeGreaterThanOrEqual(1);
    expect(l1Errors.some((r) => r.message.includes("世代"))).toBe(true);
  });

  test("project with 0 gen directories → L1 error", () => {
    // Temp dir with genealogy.yaml but NO genNN_* directories
    const d = makeTempDir();
    writeFileSync(join(d, "genealogy.yaml"), 'project:\n  name: "test"\n');

    const v = new Validator(
      makeProject([makeGen({ number: 1, dirName: "gen01_test" })], d),
    );
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    expect(l1Errors.length).toBeGreaterThanOrEqual(1);
    expect(l1Errors.some((r) => r.message.includes("目录不存在"))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// L2: Data Integrity
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — L2 data integrity", () => {
  // All L2 tests need valid L1 → use FIXTURE_DIR which has genealogy.yaml + gen01/gen02 dirs

  test("valid person data passes L2", () => {
    const v = new Validator(
      makeProject(
        [makeGen({ persons: [makePerson("gen01_张三_001", "张三", { gender: "male", birth_year: 1900 })] })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();
    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");

    expect(l2Errors.length).toBe(0);
  });

  test("invalid gender → L2 error", () => {
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [makePerson("gen01_张三_001", "张三", { gender: "invalid" as Person["gender"] })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");
    expect(l2Errors.length).toBeGreaterThanOrEqual(1);
    expect(l2Errors.some((r) => r.message.includes("性别"))).toBe(true);
  });

  test("birth_year beyond 2100 → L2 warning", () => {
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [makePerson("gen01_张三_001", "张三", { birth_year: 10000 })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l2Warnings = levelResults(results, 2).filter((r) => r.type === "warning");
    expect(l2Warnings.length).toBeGreaterThanOrEqual(1);
    expect(l2Warnings.some((r) => r.message.includes("出生年份"))).toBe(true);
  });

  test("empty string name → L2 error", () => {
    const v = new Validator(
      makeProject(
        [makeGen({ persons: [makePerson("gen01_张三_001", "")] })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");
    expect(l2Errors.length).toBeGreaterThanOrEqual(1);
    expect(l2Errors.some((r) => r.message.includes("姓名为空"))).toBe(true);
  });

  test("duplicate person ID → L2 error", () => {
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [
            makePerson("gen01_张三_001", "张三"),
            makePerson("gen01_张三_001", "李四"), // duplicate ID
          ],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");
    expect(l2Errors.length).toBeGreaterThanOrEqual(1);
    expect(l2Errors.some((r) => r.message.includes("重复"))).toBe(true);
  });

  test("death before birth → L2 error", () => {
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [makePerson("gen01_李四_001", "李四", { birth_year: 2000, death_year: 1990 })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");
    expect(l2Errors.length).toBeGreaterThanOrEqual(1);
    expect(l2Errors.some((r) => r.message.includes("死亡年份"))).toBe(true);
  });

  test("any non-empty id passes; empty id is an L2 error", () => {
    // ID 是不透明句柄（docs/topics/data-model「ID 规则」）：形状不参与解析
    const okProject = makeProject(
      [makeGen({ persons: [makePerson("bad_id", "张三")] })],
      FIXTURE_DIR,
    );
    const okResults = new Validator(okProject).validateProject();
    expect(okResults.some((r) => r.message.includes("ID格式无效"))).toBe(false);

    const badProject = makeProject(
      [makeGen({ persons: [makePerson("", "张三")] })],
      FIXTURE_DIR,
    );
    const l2Errors = levelResults(new Validator(badProject).validateProject(), 2).filter(
      (r) => r.type === "error",
    );
    expect(l2Errors.length).toBeGreaterThanOrEqual(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// L3: Relationship Consistency
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — L3 relationship consistency", () => {
  // L3 tests need valid L1 + L2 → use FIXTURE_DIR and valid person data

  test("valid parent-child relationship passes L3", () => {
    const parent = makePerson("gen01_张三_001", "张三", { gender: "male" });
    const child = makePerson("gen01_张三子_001", "张三之子", { gender: "male" });
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [parent, child],
          relationships: [makeRel("parent_child", { parent: parent.id, child: child.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l3Issues = levelResults(results, 3).filter(
      (r) => r.type === "error" || r.type === "warning",
    );
    expect(l3Issues.length).toBe(0);
  });

  test("valid spouse relationship passes L3", () => {
    const p1 = makePerson("gen01_张三_001", "张三", { gender: "male" });
    const p2 = makePerson("gen01_李四_001", "李四", { gender: "female" });
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [p1, p2],
          relationships: [makeRel("spouse", { person1: p1.id, person2: p2.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l3Issues = levelResults(results, 3).filter(
      (r) => r.type === "error" || r.type === "warning",
    );
    expect(l3Issues.length).toBe(0);
  });

  test("relationship referencing non-existent parent → L3 error", () => {
    const child = makePerson("gen01_张三子_001", "张三之子", { gender: "male" });
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [child],
          relationships: [makeRel("parent_child", { parent: "gen01_GHOST_999", child: child.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l3Errors = levelResults(results, 3).filter((r) => r.type === "error");
    expect(l3Errors.length).toBeGreaterThanOrEqual(1);
    expect(l3Errors.some((r) => r.message.includes("不存在"))).toBe(true);
  });

  test("relationship referencing non-existent child → L3 error", () => {
    const parent = makePerson("gen01_张三_001", "张三", { gender: "male" });
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [parent],
          relationships: [makeRel("parent_child", { parent: parent.id, child: "gen01_GHOST_999" })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l3Errors = levelResults(results, 3).filter((r) => r.type === "error");
    expect(l3Errors.length).toBeGreaterThanOrEqual(1);
    expect(l3Errors.some((r) => r.message.includes("不存在"))).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Gating Logic
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — gating logic", () => {
  test("L1 has errors → L2 does NOT run", () => {
    // Non-existent project path triggers L1 error immediately
    const v = new Validator(makeProject([makeGen()], "/nonexistent/path/to/project"));
    const results = v.validateProject();

    // Should have L1 errors only
    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    const l2Results = levelResults(results, 2);
    const l3Results = levelResults(results, 3);

    expect(l1Errors.length).toBeGreaterThan(0);
    expect(l2Results.length).toBe(0);
    expect(l3Results.length).toBe(0);
  });

  test("L1 clean → L2 runs → L2 has errors → L3 does NOT run", () => {
    // Valid L1 (FIXTURE_DIR) + invalid person data → L2 errors → L3 blocked
    const v = new Validator(
      makeProject(
        [makeGen({ persons: [makePerson("bad", "")] })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    const l2Errors = levelResults(results, 2).filter((r) => r.type === "error");
    const l3Results = levelResults(results, 3);

    expect(l1Errors.length).toBe(0);
    expect(l2Errors.length).toBeGreaterThan(0);
    expect(l3Results.length).toBe(0);
  });

  test("all levels clean → full validation passes", () => {
    const p1 = makePerson("gen01_张三_001", "张三", { gender: "male", birth_year: 1900 });
    const p2 = makePerson("gen01_李四_001", "李四", { gender: "female", birth_year: 1905 });
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [p1, p2],
          relationships: [makeRel("spouse", { person1: p1.id, person2: p2.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    // No errors at any level
    const allErrors = results.filter((r) => r.type === "error");
    expect(allErrors.length).toBe(0);
    // L3 ran (might produce orphan warnings for gen01, which is exempt — expect 0 L3 warnings)
    const l3Warnings = levelResults(results, 3).filter((r) => r.type === "warning");
    // gen01 persons are exempt from orphan check, so no L3 warnings expected
    expect(l3Warnings.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// validateCrossReferences()
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — validateCrossReferences()", () => {
  test("all relationship person IDs exist → no errors", () => {
    const p1 = makePerson("gen01_张三_001", "张三");
    const p2 = makePerson("gen01_李四_001", "李四");
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [p1, p2],
          relationships: [
            makeRel("parent_child", { parent: p1.id, child: p2.id }),
            makeRel("spouse", { person1: p1.id, person2: p2.id }),
          ],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateCrossReferences();

    expect(results.filter((r) => r.type === "error").length).toBe(0);
  });

  test("missing parent ID in parent_child → error", () => {
    const child = makePerson("gen01_张三子_001", "张三之子");
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [child],
          relationships: [makeRel("parent_child", { parent: "gen01_GHOST_999", child: child.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateCrossReferences();

    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((r) => r.message.includes("gen01_GHOST_999"))).toBe(true);
  });

  test("missing spouse person1 → error", () => {
    const p2 = makePerson("gen01_李四_001", "李四");
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [p2],
          relationships: [makeRel("spouse", { person1: "gen01_GHOST_999", person2: p2.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateCrossReferences();

    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((r) => r.message.includes("gen01_GHOST_999"))).toBe(true);
  });

  test("empty relationships → no cross-ref issues", () => {
    const v = new Validator(
      makeProject([makeGen({ persons: [] })], FIXTURE_DIR),
    );
    const results = v.validateCrossReferences();

    expect(results.length).toBe(0);
  });

  test("missing adoptive_parent in adoption_out → error", () => {
    const child = makePerson("gen01_张三_001", "张三");
    const bio = makePerson("gen01_生父_001", "生父");
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [child, bio],
          relationships: [
            makeRel("adoption_out", {
              biological_parent: bio.id,
              adoptive_parent: "gen01_GHOST_999",
              adoptive_child: child.id,
            }),
          ],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateCrossReferences();

    expect(results.length).toBeGreaterThanOrEqual(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Severity ordering (orderBySeverity)
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — result ordering (orderBySeverity)", () => {
  test("results are ordered errors → warnings → info", () => {
    // Use a scenario that produces both warnings and errors at different levels
    const p1 = makePerson("gen01_张三_001", "张三", { birth_year: 10000 }); // L2 warning
    const p2 = makePerson("gen01_李四_001", ""); // L2 error (empty name)
    const v = new Validator(
      makeProject([makeGen({ persons: [p1, p2] })], FIXTURE_DIR),
    );
    const results = v.validateProject();

    // Must have at least 2 results to test ordering
    expect(results.length).toBeGreaterThanOrEqual(2);
    expectOrderedBySeverity(results);
  });

  test("single result is trivially ordered", () => {
    const v = new Validator(
      makeProject(
        [makeGen({ persons: [makePerson("gen01_张三_001", "张三", { gender: "male", birth_year: 1900 })] })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();
    expectOrderedBySeverity(results);
  });

  test("multiple errors and warnings maintain correct order", () => {
    // Person with both invalid ID format (error) and birth_year out of range (warning)
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [
            makePerson("bad_id", "张三", { birth_year: 10000 }),
            makePerson("gen01_李四_001", "李四", { birth_year: 1900, death_year: 1890 }),
          ],
        })],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    // Verify errors appear before warnings
    const errorIndices: number[] = [];
    const warningIndices: number[] = [];
    results.forEach((r, i) => {
      if (r.type === "error") errorIndices.push(i);
      if (r.type === "warning") warningIndices.push(i);
    });

    if (errorIndices.length > 0 && warningIndices.length > 0) {
      expect(Math.max(...errorIndices)).toBeLessThan(Math.min(...warningIndices));
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Edge Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe("Validator — edge cases", () => {
  test("50 generations → no stack overflow", () => {
    const gens = Array.from({ length: 50 }, (_, i) =>
      makeGen({
        number: i + 1,
        dirName: `gen${String(i + 1).padStart(2, "0")}_test`,
        generationName: `gen${i + 1}`,
      }),
    );
    const v = new Validator(makeProject(gens, FIXTURE_DIR));

    // Must not throw — even if L1 produces errors for missing dirs
    expect(() => v.validateProject()).not.toThrow();
    const results = v.validateProject();
    expect(results).toBeDefined();
  });

  test("1000 persons in one generation → handled without crash", () => {
    const persons: Person[] = Array.from({ length: 1000 }, (_, i) =>
      makePerson(
        `gen01_test_${String(i + 1).padStart(4, "0")}`,
        `Person${i + 1}`,
        { gender: "male", birth_year: 1900 },
      ),
    );
    const v = new Validator(makeProject([makeGen({ persons })], FIXTURE_DIR));
    const results = v.validateProject();
    expect(results).toBeDefined();
    // Should complete without error
  });

  test("self-referencing relationship → handled without stack overflow", () => {
    const p = makePerson("gen01_张三_001", "张三");
    const v = new Validator(
      makeProject(
        [makeGen({
          persons: [p],
          relationships: [makeRel("parent_child", { parent: p.id, child: p.id })],
        })],
        FIXTURE_DIR,
      ),
    );
    // Must not crash; cross-ref check should accept valid IDs (even if self-referential)
    expect(() => v.validateProject()).not.toThrow();
    const results = v.validateProject();
    expect(results).toBeDefined();
  });

  test("empty project data (no persons, no relationships) → handled", () => {
    const v = new Validator(makeProject([makeGen()], FIXTURE_DIR));
    const results = v.validateProject();

    // L2 produces a warning about no person data; no crashes
    const l2Warning = levelResults(results, 2).find((r) => r.type === "warning");
    expect(l2Warning).toBeDefined();
    expect(l2Warning!.message).toContain("没有人物数据");
  });

  test("project directory does not exist → graceful L1 error", () => {
    const v = new Validator(makeProject([makeGen()], "/definitely/nonexistent/dir"));
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    expect(l1Errors.length).toBe(1); // should return immediately after first check
    expect(l1Errors[0].message).toContain("目录不存在");
  });

  test("genealogy.yaml unreadable → L1 error", () => {
    // Create a directory with genealogy.yaml as a directory (not file) — readFileSync would fail
    const d = makeTempDir();
    mkdirSync(join(d, "genealogy.yaml")); // directory named genealogy.yaml!

    const v = new Validator(makeProject([makeGen()], d));
    const results = v.validateProject();

    const l1Errors = levelResults(results, 1).filter((r) => r.type === "error");
    expect(l1Errors.some((r) => r.message.includes("不可读"))).toBe(true);
  });

  test("multiple generations with valid data → all pass", () => {
    // Use the FIXTURE_DIR which has gen01 and gen02 directories
    const p1 = makePerson("gen01_张三_001", "张三", { gender: "male", birth_year: 1900 });
    const p2 = makePerson("gen02_张三子_001", "张三之子", { gender: "male", birth_year: 1925 });
    const v = new Validator(
      makeProject(
        [
          makeGen({ number: 1, dirName: "gen01_test", generationName: "gen1", persons: [p1] }),
          makeGen({
            number: 2,
            dirName: "gen02_test",
            generationName: "gen2",
            persons: [p2],
            relationships: [makeRel("parent_child", { parent: p1.id, child: p2.id })],
          }),
        ],
        FIXTURE_DIR,
      ),
    );
    const results = v.validateProject();

    const allErrors = results.filter((r) => r.type === "error");
    expect(allErrors.length).toBe(0);
  });
});
