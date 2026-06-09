import { describe, test, expect } from "bun:test";
import { parseGenerationDirectory } from "../src/parser";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TMP = join(import.meta.dir, "__temp_parser_test__");

function setupDir(dirName: string, tomlContent: string): string {
  const dir = join(TMP, dirName);
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "persons.toml"), tomlContent, "utf-8");
  return dir;
}

describe("parseGenerationDirectory", () => {
  test("parses valid TOML with persons and relationships", () => {
    const dir = setupDir(
      "gen01_第一世",
      `[meta]\ngeneration_name = "第一世"\n\n[[persons]]\nid = "gen01_test_001"\nname = "张三"\ngender = "male"\n\n[[persons]]\nid = "gen01_test_002"\nname = "李四"\ngender = "female"\n\n[[relationships]]\ntype = "spouse"\nperson1 = "gen01_test_001"\nperson2 = "gen01_test_002"\n`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.number).toBe(1);
    expect(result!.generationName).toBe("第一世");
    expect(result!.dirName).toBe("gen01_第一世");
    expect(result!.persons.length).toBe(2);
    expect(result!.relationships.length).toBe(1);
    expect(result!.persons[0].name).toBe("张三");
  });

  test("returns null for missing persons.toml", () => {
    const dir = join(TMP, "gen02_empty");
    rmSync(TMP, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const result = parseGenerationDirectory(dir);
    expect(result).toBeNull();
  });

  test("throws on invalid directory name", () => {
    const dir = setupDir(
      "invalid_dir",
      `[meta]\ngeneration_name = "test"\n`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow("Invalid generation directory name");
  });

  test("throws on malformed TOML", () => {
    const dir = setupDir(
      "gen03_test",
      `[[persons]]\nid = "test"\nname = "test"\n  invalid[[[\n`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow("Malformed TOML");
  });

  test("parses generation with no relationships", () => {
    const dir = setupDir(
      "gen05_test",
      `[meta]\ngeneration_name = "第五世"\ncharacter = "武"\n\n[[persons]]\nid = "gen05_test_001"\nname = "王五"\n`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.number).toBe(5);
    expect(result!.character).toBe("武");
    expect(result!.persons.length).toBe(1);
    expect(result!.relationships.length).toBe(0);
  });

  test("parses generation with only meta and no persons", () => {
    const dir = setupDir(
      "gen06_第六世",
      `[meta]\ngeneration_name = "第六世"\n`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons.length).toBe(0);
    expect(result!.relationships.length).toBe(0);
    expect(result!.generationName).toBe("第六世");
  });

  test("handles empty persons.toml gracefully", () => {
    const dir = setupDir("gen07_test", "");
    // Should not crash — may return null or throw ParseError
    expect(() => parseGenerationDirectory(dir)).not.toThrow();
  });

  test("parses duplicate person IDs without throwing", () => {
    const dir = setupDir(
      "gen08_test",
      `[meta]\ngeneration_name = "第八世"\n\n[[persons]]\nid = "gen08_dup_001"\nname = "张三"\ngender = "male"\n\n[[persons]]\nid = "gen08_dup_001"\nname = "李四"\ngender = "female"\n`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons.length).toBe(2);
  });

  test("parses large numeric fields within schema bounds", () => {
    const dir = setupDir(
      "gen09_test",
      `[meta]\ngeneration_name = "第九世"\n\n[[persons]]\nid = "gen09_test_001"\nname = "王五"\ngender = "male"\nbirth_year = 9999\n`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons[0].birth_year).toBe(9999);
  });

  // Cleanup
  test("cleanup", () => {
    rmSync(TMP, { recursive: true, force: true });
  });
});
