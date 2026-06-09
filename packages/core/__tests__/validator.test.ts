import { describe, test, expect, afterAll } from "bun:test";
import { Validator } from "../src/validator";
import type { ProjectData, GenerationData } from "../src/types";
import type { Person, Relationship } from "../src/models";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Resolve fixture directory relative to this test file. */
const FIXTURE_DIR = join(import.meta.dir, "__fixtures__");

/** ProjectData backed by the shared fixture directory (L1 passes). */
function makeProjectWithFixture(
  generations: GenerationData[],
): ProjectData {
  return {
    generations,
    projectPath: FIXTURE_DIR,
    genealogyConfig: { project: { name: "test" } },
  };
}

/** ProjectData using a given path (for L1 failure scenarios). */
function makeProject(
  projectPath: string,
  generations: GenerationData[],
): ProjectData {
  return {
    generations,
    projectPath,
    genealogyConfig: { project: { name: "test" } },
  };
}

function makePerson(
  id: string,
  name: string,
  overrides: Partial<Person> = {},
): Person {
  return { id, name, ...overrides };
}

function makeRel(
  type: string,
  fields: Record<string, string>,
): Relationship {
  return { type, ...fields } as unknown as Relationship;
}

function makeGen(overrides: Partial<GenerationData> = {}): GenerationData {
  return {
    number: 1,
    dirName: "gen01_test",
    generationName: "test",
    persons: [],
    relationships: [],
    ...overrides,
  };
}

// ── L1: Project Structure ──────────────────────────────────────────────────

describe("Validator - L1 project structure", () => {
  const tempDirs: string[] = [];

  afterAll(() => {
    for (const d of tempDirs) {
      try { if (existsSync(d)) rmSync(d, { recursive: true, force: true }); } catch { /* best-effort */ }
    }
  });

  describe.each([
    ["有效项目（夹具目录）", FIXTURE_DIR, [makeGen()], "valid"],
    ["缺少 genealogy.yaml", () => {
      const d = mkdtempSync(join(tmpdir(), "genealogy-test-"));
      tempDirs.push(d);
      return d;
    }, [makeGen()], "error"],
    ["世代数据为空", FIXTURE_DIR, [], "error"],
  ])("L1: %s", (_label, projectPathOrFactory, generations, expected) => {
    test("produces expected L1 results", () => {
      const projectPath =
        typeof projectPathOrFactory === "function"
          ? (projectPathOrFactory as () => string)()
          : (projectPathOrFactory as string);

      const v = new Validator(makeProject(projectPath, generations as GenerationData[]));
      const results = v.validateProject();
      const l1Errors = results.filter((r) => r.type === "error" && r.level === 1);

      if (expected === "valid") {
        expect(l1Errors.length).toBe(0);
      } else {
        expect(l1Errors.length).toBeGreaterThanOrEqual(1);
      }
    });
  });
});

// ── L2: Data Integrity ─────────────────────────────────────────────────────

describe("Validator - L2 data integrity", () => {
  describe.each([
    [
      "有效人物",
      [makePerson("gen01_a_001", "张三", { gender: "male", birth_year: 1900 })],
      "valid",
    ],
    [
      "ID 格式无效",
      [makePerson("bad_id", "张三")],
      "error",
    ],
    [
      "ID 重复",
      [makePerson("gen01_a_001", "张三"), makePerson("gen01_a_001", "李四")],
      "error",
    ],
    [
      "姓名为空",
      [makePerson("gen01_a_001", "")],
      "error",
    ],
    [
      "性别值无效",
      [makePerson("gen01_a_001", "张三", { gender: "invalid" as Person["gender"] })],
      "error",
    ],
    [
      "逝世年份早于出生年份",
      [makePerson("gen01_b_001", "李四", { birth_year: 2000, death_year: 1990 })],
      "error",
    ],
  ])("L2: %s", (_label, persons, expected) => {
    test("produces expected L2 result", () => {
      const v = new Validator(
        makeProjectWithFixture([makeGen({ persons: persons as Person[] })]),
      );
      const results = v.validateProject();
      const l2Errors = results.filter((r) => r.type === "error" && r.level === 2);

      if (expected === "valid") {
        expect(l2Errors.length).toBe(0);
      } else {
        expect(l2Errors.length).toBeGreaterThanOrEqual(1);
      }
    });
  });
});

// ── L3: Relationship Consistency ───────────────────────────────────────────

describe("Validator - L3 relationship consistency", () => {
  describe.each([
    [
      "有效亲子关系",
      [
        makePerson("gen01_a_001", "张三"),
        makePerson("gen01_b_001", "张三之子"),
      ],
      [makeRel("parent_child", { parent: "gen01_a_001", child: "gen01_b_001" })],
      "valid",
    ],
    [
      "亲子关系引用了不存在的 parent",
      [makePerson("gen01_b_001", "张三之子")],
      [makeRel("parent_child", { parent: "gen01_GHOST_999", child: "gen01_b_001" })],
      "error",
    ],
    [
      "亲子关系引用了不存在的 child",
      [makePerson("gen01_a_001", "张三")],
      [makeRel("parent_child", { parent: "gen01_a_001", child: "gen01_GHOST_999" })],
      "error",
    ],
    [
      "配偶关系引用了不存在的人物",
      [makePerson("gen01_a_001", "张三")],
      [makeRel("spouse", { person1: "gen01_a_001", person2: "gen01_GHOST_999" })],
      "error",
    ],
    [
      "有效配偶关系",
      [
        makePerson("gen01_a_001", "张三"),
        makePerson("gen01_b_001", "李四"),
      ],
      [makeRel("spouse", { person1: "gen01_a_001", person2: "gen01_b_001" })],
      "valid",
    ],
  ])("L3: %s", (_label, persons, relationships, expected) => {
    test("produces expected L3 result", () => {
      const v = new Validator(
        makeProjectWithFixture([
          makeGen({
            persons: persons as Person[],
            relationships: relationships as Relationship[],
          }),
        ]),
      );
      const results = v.validateProject();
      const l3Issues = results.filter(
        (r) => r.level === 3 && (r.type === "error" || r.type === "warning"),
      );

      if (expected === "valid") {
        expect(l3Issues.length).toBe(0);
      } else {
        expect(l3Issues.length).toBeGreaterThanOrEqual(1);
      }
    });
  });
});
