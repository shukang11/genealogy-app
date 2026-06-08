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
});
