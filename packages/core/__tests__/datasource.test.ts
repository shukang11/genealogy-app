/**
 * TomlDataSource unit tests.
 *
 * Validates all DataSource interface methods (listGenerations, loadGeneration,
 * saveGeneration) plus error handling for corrupted files, missing directories,
 * and edge cases.
 *
 * Uses a temporary directory under import.meta.dir for isolation.
 * All paths are cross-platform — never hardcoded /tmp/.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";
import { TomlDataSource } from "../src/datasource";
import { makePerson, makeRel, makeGen } from "./helpers";

// ─── Temp directory management ───────────────────────────────────────────────

const TEST_DIR = join(import.meta.dir, "__temp_datasource_test__");
const CORRUPT_DIR = join(import.meta.dir, "__temp_datasource_corrupt__");
const EMPTY_DIR = join(import.meta.dir, "__temp_datasource_empty__");
const MISSING_DIR = join(import.meta.dir, "__temp_datasource_nonexistent__");

function writeToml(dir: string, content: string) {
  writeFileSync(join(dir, "persons.toml"), content, "utf-8");
}

function createGenDir(base: string, num: number, suffix: string) {
  const genStr = num.toString().padStart(2, "0");
  const dirName = `gen${genStr}_${suffix}`;
  const fullPath = join(base, dirName);
  mkdirSync(fullPath, { recursive: true });
  return fullPath;
}

// ─── Fixture data ────────────────────────────────────────────────────────────

const GEN1_CONTENT = `[meta]
generation_name = "第一世"
character = "文"

[[persons]]
id = "gen01_test_001"
name = "张三"
gender = "male"

[[persons]]
id = "gen01_test_002"
name = "李四"
gender = "female"
`;

const GEN2_CONTENT = `[meta]
generation_name = "第二世"

[[persons]]
id = "gen02_test_001"
name = "王五"
`;

// ─── Setup / Teardown ───────────────────────────────────────────────────────

describe("TomlDataSource", () => {
  beforeAll(() => {
    // Clean up any leftover from previous runs
    for (const dir of [TEST_DIR, CORRUPT_DIR, EMPTY_DIR, MISSING_DIR]) {
      rmSync(dir, { recursive: true, force: true });
    }

    // ── Main test dir with two valid generations ──
    mkdirSync(TEST_DIR, { recursive: true });
    mkdirSync(join(TEST_DIR, "gen01_第一世"), { recursive: true });
    mkdirSync(join(TEST_DIR, "gen02_第二世"), { recursive: true });
    writeToml(join(TEST_DIR, "gen01_第一世"), GEN1_CONTENT);
    writeToml(join(TEST_DIR, "gen02_第二世"), GEN2_CONTENT);

    // ── Empty project dir (no genNN_* subdirs) ──
    mkdirSync(EMPTY_DIR, { recursive: true });

    // ── Corrupt test dir: valid genNN_ dirs but bad TOML inside ──
    mkdirSync(CORRUPT_DIR, { recursive: true });

    const gen01Corrupt = createGenDir(CORRUPT_DIR, 1, "第一世");
    // Binary garbage mixed into valid TOML
    writeFileSync(
      join(gen01Corrupt, "persons.toml"),
      Buffer.from([
        ...Buffer.from('[meta]\ngeneration_name = "corrupt"\n', "utf-8"),
        0x00, 0x89, 0xFF, 0xFE, 0x01, 0x02,
      ]),
    );

    const gen02Trunc = createGenDir(CORRUPT_DIR, 2, "第二世");
    writeToml(gen02Trunc, "[meta]\ngeneration_name");

    const gen03Whitespace = createGenDir(CORRUPT_DIR, 3, "第三世");
    writeToml(gen03Whitespace, "   \n\t\n   ");

    // gen04 has valid directory but NO persons.toml file
    createGenDir(CORRUPT_DIR, 4, "第四世");
  });

  afterAll(() => {
    for (const dir of [TEST_DIR, CORRUPT_DIR, EMPTY_DIR, MISSING_DIR]) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // ─── listGenerations() tests ───────────────────────────────────────────────

  test("listGenerations returns sorted GenerationMeta[]", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const metas = await ds.listGenerations();
    expect(metas.length).toBe(2);
    expect(metas[0].generation_name).toBe("第一世");
    expect(metas[0].character).toBe("文");
    expect(metas[1].generation_name).toBe("第二世");
  });

  test("listGenerations empty project directory → empty array", async () => {
    const ds = new TomlDataSource(EMPTY_DIR);
    const metas = await ds.listGenerations();
    expect(metas.length).toBe(0);
  });

  test("listGenerations non-existent path → throws", () => {
    const ds = new TomlDataSource(MISSING_DIR);
    // readdirSync throws synchronously inside listGenerations
    expect(() => ds.listGenerations()).toThrow();
  });

  // ─── loadGeneration() tests ────────────────────────────────────────────────

  test("loadGeneration returns correct GenerationData", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    expect(gen.number).toBe(1);
    expect(gen.generationName).toBe("第一世");
    expect(gen.persons.length).toBe(2);
    expect(gen.persons[0].name).toBe("张三");
    expect(gen.dirName).toBe("gen01_第一世");
  });

  test("loadGeneration non-existent generation number → throws", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    await expect(ds.loadGeneration(99)).rejects.toThrow(
      "Generation 99 directory not found",
    );
  });

  test("loadGeneration dir exists but no persons.toml → throws", async () => {
    const ds = new TomlDataSource(CORRUPT_DIR);
    // gen04 exists as directory but has no persons.toml file
    await expect(ds.loadGeneration(4)).rejects.toThrow(
      "No generation data found in",
    );
  });

  // ─── saveGeneration() tests ────────────────────────────────────────────────

  test("saveGeneration round-trip preserves data", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.generationName = "修改后";
    gen.notes = "test note";
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.generationName).toBe("修改后");
    expect(reloaded.notes).toBe("test note");
  });

  test("saveGeneration with empty persons array works", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    const originalName = gen.generationName;
    gen.persons = [];
    gen.relationships = [];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons.length).toBe(0);
    expect(reloaded.relationships.length).toBe(0);
    expect(reloaded.generationName).toBe(originalName);
  });

  test("saveGeneration updates listGenerations metadata", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.generationName = "更新后";
    await ds.saveGeneration(1, gen);

    const metas = await ds.listGenerations();
    const found = metas.find((m) => m.generation_name === "更新后");
    expect(found).toBeDefined();
    expect(found!.generation_name).toBe("更新后");
  });

  // ─── Round-trip fidelity tests ─────────────────────────────────────────────

  test("multiple persons and relationships round-trip", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [
      makePerson("gen01_r_001", "赵大", { gender: "male" }),
      makePerson("gen01_r_002", "钱二", { gender: "female" }),
      makePerson("gen01_r_003", "孙三", { gender: "male" }),
      makePerson("gen01_r_004", "周四", { gender: "female" }),
      makePerson("gen01_r_005", "吴五", { gender: "male" }),
    ];
    gen.relationships = [
      makeRel("spouse", { person1: "gen01_r_001", person2: "gen01_r_002" }),
      makeRel("parent_child", { parent: "gen01_r_001", child: "gen01_r_003" }),
      makeRel("sibling", { person1: "gen01_r_003", person2: "gen01_r_004" }),
    ];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons.length).toBe(5);
    expect(reloaded.relationships.length).toBe(3);
    expect(reloaded.persons[0].name).toBe("赵大");
    expect(reloaded.relationships[0].type).toBe("spouse");
  });

  test("Chinese special characters round-trip intact", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [
      makePerson("gen01_chinese_001", "张「文化」三", {
        story: "备注（含括号）",
        gender: "male",
      }),
    ];
    gen.relationships = [];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons[0].name).toBe("张「文化」三");
    expect(reloaded.persons[0].story).toBe("备注（含括号）");
  });

  test("married_to round-trips on save/load", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [
      makePerson("gen01_married_001", "张玉贞", {
        gender: "female",
        married_to: "适赵氏",
      }),
      makePerson("gen01_married_002", "张仕权", { gender: "male" }),
    ];
    gen.relationships = [];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    const female = reloaded.persons.find((p) => p.id === "gen01_married_001");
    const male = reloaded.persons.find((p) => p.id === "gen01_married_002");
    expect(female?.married_to).toBe("适赵氏");
    // 男性和缺省记录不携带 married_to
    expect(male?.married_to).toBeUndefined();
  });

  // ─── Corrupted data (adversarial) tests ────────────────────────────────────

  test("corrupted TOML with binary data → throws meaningful error", async () => {
    const ds = new TomlDataSource(CORRUPT_DIR);
    await expect(ds.loadGeneration(1)).rejects.toThrow("Malformed TOML");
  });

  test("truncated TOML file → throws", async () => {
    const ds = new TomlDataSource(CORRUPT_DIR);
    await expect(ds.loadGeneration(2)).rejects.toThrow("Malformed TOML");
  });

  test("whitespace-only TOML file → throws or returns gracefully", async () => {
    const ds = new TomlDataSource(CORRUPT_DIR);
    // Whitespace-only file parses as empty object; persons/relationships
    // default to empty arrays and generation_name falls back to "第3世"
    const gen = await ds.loadGeneration(3);
    expect(gen.number).toBe(3);
    expect(gen.persons).toEqual([]);
    expect(gen.relationships).toEqual([]);
  });

  // ─── Error handling tests ──────────────────────────────────────────────────

  test("loadGeneration throws Error for non-existent gen dir", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    await expect(ds.loadGeneration(42)).rejects.toThrow(Error);
  });

  test("listGenerations on non-existent path → directory read error", () => {
    const ds = new TomlDataSource(MISSING_DIR);
    expect(() => ds.listGenerations()).toThrow();
  });
});
