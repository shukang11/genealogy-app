/**
 * Parser test suite — comprehensive GAM-aligned tests.
 *
 * Covers:
 *   - ParseError class (independent)
 *   - parseGenerationDirectory (10 scenarios)
 *   - parseProject (2 scenarios)
 *   - createTemplateToml (1 scenario)
 *
 * Uses import.meta.dir for temp directory management, and imports
 * shared factory helpers from ./helpers where applicable.
 */

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import {
  parseGenerationDirectory,
  parseProject,
  parseGenealogyYaml,
  createTemplateToml,
  ParseError,
} from "../src/parser";
import { makePerson, makeRel, makeGen, makeProject } from "./helpers";
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { join, basename } from "node:path";

// ─── Temp directory management ──────────────────────────────────────────────

const TMP = join(import.meta.dir, "__temp_parser_rewrite__");

/** Create a generation directory with a persons.toml file and return its path. */
function setupGenDir(dirName: string, tomlContent: string): string {
  const dir = join(TMP, dirName);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "persons.toml"), tomlContent, "utf-8");
  return dir;
}

/** Generate TOML content with the given number of persons (for large-data tests). */
function generateLargeToml(personCount: number): string {
  let toml = '[meta]\ngeneration_name = "大世代"\ncharacter = "大"\n\n';
  for (let i = 1; i <= personCount; i++) {
    const padded = i.toString().padStart(3, "0");
    toml += `[[persons]]\n`;
    toml += `id = "gen10_large_${padded}"\n`;
    toml += `name = "测试人物${i}"\n`;
    toml += `gender = "male"\n`;
    toml += `birth_year = ${1900 + (i % 100)}\n\n`;
  }
  return toml;
}

/** Create a minimal project directory structure for parseProject tests. */
function setupProjectDir(
  projectName: string,
  description?: string,
): { projectPath: string; genDir: string } {
  const projectPath = join(TMP, projectName);
  const genDir = join(projectPath, "gen01_第一世");

  mkdirSync(projectPath, { recursive: true });
  mkdirSync(genDir, { recursive: true });

  // Write genealogy.yaml
  let yaml = `project:\n  name: ${projectName}`;
  if (description) {
    yaml += `\n  description: ${description}`;
  }
  writeFileSync(join(projectPath, "genealogy.yaml"), yaml, "utf-8");

  // Write persons.toml for the generation
  const toml = `[meta]\ngeneration_name = "第一世"\n\n[[persons]]\nid = "gen01_test_001"\nname = "张三"\ngender = "male"\n\n[[unions]]\nid = "u_test_1"\nhusband = "gen01_test_001"\norder = 1\n`;
  writeFileSync(join(genDir, "persons.toml"), toml, "utf-8");

  return { projectPath, genDir };
}

beforeAll(() => {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
});

afterAll(() => {
  rmSync(TMP, { recursive: true, force: true });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ParseError class
// ═══════════════════════════════════════════════════════════════════════════════

describe("ParseError", () => {
  test("creates ParseError with message and filePath", () => {
    const err = new ParseError("something went wrong", "/path/to/file.toml");
    expect(err.message).toBe("something went wrong");
    expect(err.filePath).toBe("/path/to/file.toml");
  });

  test("sets name to 'ParseError'", () => {
    const err = new ParseError("test", "/f");
    expect(err.name).toBe("ParseError");
  });

  test("is instanceof Error and ParseError", () => {
    const err = new ParseError("test", "/f");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ParseError);
  });

  test("filePath is optional (undefined when omitted)", () => {
    const err = new ParseError("no path");
    expect(err.filePath).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// parseGenerationDirectory
// ═══════════════════════════════════════════════════════════════════════════════

describe("parseGenerationDirectory", () => {
  // ── Happy path ────────────────────────────────────────────────────────────

  test("parses valid TOML with persons and a union", () => {
    const dir = setupGenDir(
      "gen01_第一世",
      `[meta]
generation_name = "第一世"
character = "仁"

[[persons]]
id = "gen01_test_001"
name = "张三"
gender = "male"
birth_year = 1920

[[persons]]
id = "gen01_test_002"
name = "李四"
gender = "female"
birth_year = 1925

[[unions]]
id = "u_test_1"
husband = "gen01_test_001"
wife = "gen01_test_002"
order = 1
`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.number).toBe(1);
    expect(result!.dirName).toBe("gen01_第一世");
    expect(result!.generationName).toBe("第一世");
    expect(result!.character).toBe("仁");
    expect(result!.persons).toHaveLength(2);
    expect(result!.persons[0].name).toBe("张三");
    expect(result!.persons[0].birth_year).toBe(1920);
    expect(result!.unions).toHaveLength(1);
    expect(result!.unions?.[0].husband).toBe("gen01_test_001");
    // 关系不在输入里：只由 parseProject 从单元推导
    expect(result!.relationships).toHaveLength(0);
  });

  test("parses generation with no relationships (only persons)", () => {
    const dir = setupGenDir(
      "gen05_第五世",
      `[meta]
generation_name = "第五世"
character = "武"

[[persons]]
id = "gen05_test_001"
name = "王五"
gender = "male"
`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.number).toBe(5);
    expect(result!.character).toBe("武");
    expect(result!.persons).toHaveLength(1);
    expect(result!.relationships).toHaveLength(0);
  });

  test("parses generation with only meta and no persons", () => {
    const dir = setupGenDir(
      "gen06_第六世",
      `[meta]
generation_name = "第六世"
notes = "empty generation"
`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons).toHaveLength(0);
    expect(result!.relationships).toHaveLength(0);
    expect(result!.generationName).toBe("第六世");
    expect(result!.notes).toBe("empty generation");
  });

  // ── Missing / empty ───────────────────────────────────────────────────────

  test("returns null for missing persons.toml", () => {
    const dir = join(TMP, "gen02_empty");
    mkdirSync(dir, { recursive: true });
    const result = parseGenerationDirectory(dir);
    expect(result).toBeNull();
  });

  test("handles empty persons.toml gracefully", () => {
    const dir = setupGenDir("gen07_test", "");
    // Should not crash; smol-toml returns {} for empty string
    expect(() => parseGenerationDirectory(dir)).not.toThrow();
  });

  // ── Error cases ───────────────────────────────────────────────────────────

  test("throws on invalid directory name (not matching genNN_*)", () => {
    const dir = setupGenDir(
      "invalid_dir",
      `[meta]\ngeneration_name = "test"\n`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow(
      "Invalid generation directory name",
    );
  });

  test("throws on malformed TOML", () => {
    const dir = setupGenDir(
      "gen03_test",
      "[[persons]]\nid = \"test\"\nname = \"test\"\n  invalid[[[\n",
    );
    expect(() => parseGenerationDirectory(dir)).toThrow("Malformed TOML");
  });

  test("throws on invalid person ID format", () => {
    const dir = setupGenDir(
      "gen04_test",
      `[meta]
generation_name = "第四世"

[[persons]]
id = "bad_id"
name = "某人"
`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow(
      "Person validation error",
    );
  });

  test("拒绝旧格式 [[relationships]]，并提示迁移", () => {
    const dir = setupGenDir(
      "gen04_rel",
      `[meta]
generation_name = "第四世"

[[relationships]]
type = "nonexistent"
person1 = "a"
person2 = "b"
`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow(
      "[[relationships]] 已移除",
    );
  });

  // ── Edge cases ────────────────────────────────────────────────────────────

  test("allows duplicate person IDs (parser does not deduplicate)", () => {
    const dir = setupGenDir(
      "gen08_dup",
      `[meta]
generation_name = "第八世"

[[persons]]
id = "gen08_dup_001"
name = "张三"
gender = "male"

[[persons]]
id = "gen08_dup_001"
name = "李四"
gender = "female"
`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons).toHaveLength(2);
    // Both have the same ID — parser passes through without dedup
    expect(result!.persons[0].id).toBe("gen08_dup_001");
    expect(result!.persons[1].id).toBe("gen08_dup_001");
  });

  test("throws on Unicode directory names that do NOT match genNN_*", () => {
    // Chinese-only dir name, no genNN_ prefix
    const dir = setupGenDir(
      "第一世",
      `[meta]\ngeneration_name = "第一世"\n`,
    );
    expect(() => parseGenerationDirectory(dir)).toThrow(
      "Invalid generation directory name",
    );
  });

  test("handles extremely large TOML (100+ persons) without crashing", () => {
    const toml = generateLargeToml(100);
    const dir = setupGenDir("gen10_large", toml);
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.persons).toHaveLength(100);
    expect(result!.generationName).toBe("大世代");
  });

  test("parses generation with parent_child relationship", () => {
    const dir = setupGenDir(
      "gen11_family",
      `[meta]
generation_name = "第十一世"

[[persons]]
id = "gen11_father_001"
name = "父亲"
gender = "male"

[[persons]]
id = "gen11_child_001"
name = "孩子"
gender = "male"

[[child_links]]
union = "u_prev_1"
child = "gen11_child_001"
kind = "biological"
`,
    );
    const result = parseGenerationDirectory(dir);
    expect(result).not.toBeNull();
    expect(result!.childLinks).toHaveLength(1);
    expect(result!.childLinks?.[0].kind).toBe("biological");
    expect(result!.relationships).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// parseGenealogyYaml
// ═══════════════════════════════════════════════════════════════════════════════

describe("parseGenealogyYaml", () => {
  test("parses a minimal genealogy.yaml", () => {
    const yamlPath = join(TMP, "genealogy_min.yaml");
    writeFileSync(yamlPath, "project:\n  name: Test Project\n", "utf-8");
    const config = parseGenealogyYaml(yamlPath);
    expect(config.project.name).toBe("Test Project");
  });

  test("parses genealogy.yaml with description", () => {
    const yamlPath = join(TMP, "genealogy_desc.yaml");
    writeFileSync(
      yamlPath,
      "project:\n  name: My Project\n  description: A test genealogy\n",
      "utf-8",
    );
    const config = parseGenealogyYaml(yamlPath);
    expect(config.project.name).toBe("My Project");
    expect(config.project.description).toBe("A test genealogy");
  });

  test("parses genealogy.yaml with optional cover title", () => {
    const yamlPath = join(TMP, "genealogy_title.yaml");
    writeFileSync(
      yamlPath,
      'project:\n  name: demo_project\n  title: 张氏族谱\n  description: 测试描述\n',
      "utf-8",
    );
    const config = parseGenealogyYaml(yamlPath);
    expect(config.project.name).toBe("demo_project");
    expect(config.project.title).toBe("张氏族谱");
    expect(config.project.description).toBe("测试描述");
  });

  test("throws for missing genealogy.yaml", () => {
    const yamlPath = join(TMP, "nonexistent.yaml");
    expect(() => parseGenealogyYaml(yamlPath)).toThrow(
      "Config file not found",
    );
  });

  test("throws for config missing project.name", () => {
    const yamlPath = join(TMP, "genealogy_noname.yaml");
    writeFileSync(yamlPath, "project:\n  description: no name\n", "utf-8");
    expect(() => parseGenealogyYaml(yamlPath)).toThrow(
      "genealogy.yaml must contain a project.name field",
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// parseProject
// ═══════════════════════════════════════════════════════════════════════════════

describe("parseProject", () => {
  test("parses a minimal project with one generation", () => {
    const { projectPath } = setupProjectDir("minimal_project");
    const result = parseProject(projectPath);

    expect(result.projectPath).toBe(projectPath);
    expect(result.genealogyConfig.project.name).toBe("minimal_project");
    expect(result.generations).toHaveLength(1);
    expect(result.generations[0].number).toBe(1);
    expect(result.generations[0].dirName).toBe("gen01_第一世");
    expect(result.generations[0].persons).toHaveLength(1);
  });

  test("parses a project with description in genealogy.yaml", () => {
    const { projectPath } = setupProjectDir(
      "desc_project",
      "A genealogy with a description",
    );
    const result = parseProject(projectPath);

    expect(result.genealogyConfig.project.name).toBe("desc_project");
    expect(result.genealogyConfig.project.description).toBe(
      "A genealogy with a description",
    );
    expect(result.generations).toHaveLength(1);
  });

  test("throws for nonexistent project path", () => {
    const nonexistent = join(TMP, "nonexistent_project");
    expect(() => parseProject(nonexistent)).toThrow(
      "Project path does not exist",
    );
  });

  test("skips genNN_* dirs without valid persons.toml", () => {
    const projectPath = join(TMP, "skip_project");
    const validGenDir = join(projectPath, "gen01_valid");
    const emptyGenDir = join(projectPath, "gen02_empty");

    mkdirSync(projectPath, { recursive: true });
    mkdirSync(validGenDir, { recursive: true });
    mkdirSync(emptyGenDir, { recursive: true });

    // Valid generation
    writeFileSync(
      join(validGenDir, "persons.toml"),
      `[meta]\ngeneration_name = "第一世"\n\n[[persons]]\nid = "gen01_test_001"\nname = "张三"\ngender = "male"\n`,
      "utf-8",
    );

    // No persons.toml in gen02_empty

    // Config
    writeFileSync(
      join(projectPath, "genealogy.yaml"),
      "project:\n  name: Skip Test\n",
      "utf-8",
    );

    const result = parseProject(projectPath);
    expect(result.generations).toHaveLength(1);
    expect(result.generations[0].number).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// createTemplateToml
// ═══════════════════════════════════════════════════════════════════════════════

describe("createTemplateToml", () => {
  test("creates template for generation 1 with custom name", () => {
    const genDir = join(TMP, "template_gen", "gen01_第一世");
    createTemplateToml(genDir, 1, "第一世");

    const tomlPath = join(genDir, "persons.toml");
    expect(existsSync(tomlPath)).toBe(true);

    const content = readFileSync(tomlPath, "utf-8");
    // Verify structural markers
    expect(content).toContain("[meta]");
    expect(content).toContain('generation_name = "第一世"');
    // 空模板：不含实体示例，人物/关系为空
    expect(content).not.toContain('id = "gen01_example_001"');
    expect(content).not.toContain('id = "gen01_spouse_001"');
    expect(content).not.toContain('type = "spouse"\nperson1');
    // 注释形式的字段说明保留
    expect(content).toContain("# [[persons]]");

    // Verify resources directory was created
    const resourcesDir = join(genDir, "resources");
    expect(existsSync(resourcesDir)).toBe(true);
  });

  test("creates template with default generation name when name omitted", () => {
    const genDir = join(TMP, "template_gen", "gen02_default");
    createTemplateToml(genDir, 2);

    const content = readFileSync(join(genDir, "persons.toml"), "utf-8");
    expect(content).toContain('generation_name = "第2世"');
    // 空模板：不含实体示例
    expect(content).not.toContain('id = "gen02_example_001"');
  });

  test("writes character (字辈) into template meta when provided", () => {
    const genDir = join(TMP, "template_gen", "gen03_char");
    createTemplateToml(genDir, 3, "第三世", "德");

    const content = readFileSync(join(genDir, "persons.toml"), "utf-8");
    expect(content).toContain('character = "德"');
  });

  test("defaults character to empty when omitted", () => {
    const genDir = join(TMP, "template_gen", "gen04_nochar");
    createTemplateToml(genDir, 4);

    const content = readFileSync(join(genDir, "persons.toml"), "utf-8");
    expect(content).toContain('character = ""');
  });
});
