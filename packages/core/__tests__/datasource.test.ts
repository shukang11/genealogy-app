import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TomlDataSource } from "../src/datasource";

const TEST_DIR = join(import.meta.dir, "__temp_datasource_test__");

function writeToml(dir: string, content: string) {
  writeFileSync(join(dir, "persons.toml"), content, "utf-8");
}

describe("TomlDataSource", () => {
  beforeAll(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(TEST_DIR, { recursive: true });
    mkdirSync(join(TEST_DIR, "gen01_第一世"), { recursive: true });
    mkdirSync(join(TEST_DIR, "gen02_第二世"), { recursive: true });

    writeToml(
      join(TEST_DIR, "gen01_第一世"),
      `[meta]\ngeneration_name = "第一世"\ncharacter = "文"\n\n[[persons]]\nid = "gen01_test_001"\nname = "张三"\ngender = "male"\n\n[[persons]]\nid = "gen01_test_002"\nname = "李四"\ngender = "female"\n`,
    );
    writeToml(
      join(TEST_DIR, "gen02_第二世"),
      `[meta]\ngeneration_name = "第二世"\n\n[[persons]]\nid = "gen02_test_001"\nname = "王五"\n`,
    );
  });

  afterAll(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  test("listGenerations returns sorted GenerationMeta[]", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const metas = await ds.listGenerations();
    expect(metas.length).toBe(2);
    expect(metas[0].generation_name).toBe("第一世");
    expect(metas[1].generation_name).toBe("第二世");
    expect(metas[0].character).toBe("文");
  });

  test("loadGeneration returns GenerationData", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    expect(gen.number).toBe(1);
    expect(gen.generationName).toBe("第一世");
    expect(gen.persons.length).toBe(2);
    expect(gen.persons[0].name).toBe("张三");
    expect(gen.dirName).toBe("gen01_第一世");
  });

  test("loadGeneration throws for non-existent generation", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    await expect(ds.loadGeneration(99)).rejects.toThrow();
  });

  test("saveGeneration writes TOML that can be read back", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.generationName = "修改后";
    gen.notes = "test note";
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.generationName).toBe("修改后");
    expect(reloaded.notes).toBe("test note");
  });

  test("save and load empty persons array", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [];
    gen.relationships = [];
    const originalName = gen.generationName;
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons.length).toBe(0);
    expect(reloaded.relationships.length).toBe(0);
    expect(reloaded.generationName).toBe(originalName);
  });

  test("multiple persons and relationships round-trip", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [
      { id: "gen01_round_001", name: "赵大", gender: "male" },
      { id: "gen01_round_002", name: "钱二", gender: "female" },
      { id: "gen01_round_003", name: "孙三", gender: "male" },
      { id: "gen01_round_004", name: "周四", gender: "female" },
      { id: "gen01_round_005", name: "吴五", gender: "male" },
    ];
    gen.relationships = [
      { type: "spouse", person1: "gen01_round_001", person2: "gen01_round_002" },
      { type: "parent_child", parent: "gen01_round_001", child: "gen01_round_003" },
      { type: "sibling", person1: "gen01_round_003", person2: "gen01_round_004" },
    ];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons.length).toBe(5);
    expect(reloaded.relationships.length).toBe(3);
    expect(reloaded.persons[0].name).toBe("赵大");
    expect(reloaded.relationships[0].type).toBe("spouse");
  });

  test("Chinese special characters round-trip", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const gen = await ds.loadGeneration(1);
    gen.persons = [
      {
        id: "gen01_chinese_001",
        name: "张「文化」三",
        story: "备注（含括号）",
        gender: "male",
      },
    ];
    gen.relationships = [];
    await ds.saveGeneration(1, gen);

    const reloaded = await ds.loadGeneration(1);
    expect(reloaded.persons[0].name).toBe("张「文化」三");
    expect(reloaded.persons[0].story).toBe("备注（含括号）");
  });

  test("saveGeneration updates listGenerations", async () => {
    const ds = new TomlDataSource(TEST_DIR);
    const metasBefore = await ds.listGenerations();

    // Save gen01 with modified data
    const gen = await ds.loadGeneration(1);
    gen.generationName = "更新后";
    await ds.saveGeneration(1, gen);

    const metasAfter = await ds.listGenerations();
    const found = metasAfter.find((m) => m.generation_name === "更新后");
    expect(found).toBeDefined();
    expect(found!.generation_name).toBe("更新后");
  });
});
