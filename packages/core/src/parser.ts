/**
 * TOML File Parser
 *
 * Parses persons.toml files using smol-toml.
 * Aligns with the Python parser in genealogy/parsers/toml_parser.py.
 *
 * TOML structure per generation directory (genNN_name/):
 *   [meta]          — generation_name, character, notes
 *   [[persons]]     — person records (id, name, gender, birth_year, ...)
 *   [[unions]]      — 婚配单元（一对配偶）
 *   [[child_links]] — 子女挂靠（子女 → 单元）
 *   [[relationships]] — 遗留关系表（迁移完成后删除）
 */

import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { parse as parseYaml } from "smol-toml";
import { PersonSchema, RelationshipSchema, UnionSchema, ChildLinkSchema } from "./models";
import type { Person, Relationship, Union, ChildLink } from "./models";
import type { ProjectData, GenerationData, GenerationMeta, GenealogyConfig } from "./types";

// Re-export types
export type { ProjectData, GenerationData, GenerationMeta, GenealogyConfig };

// ─── Error Classes ────────────────────────────────────────────────────────

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly filePath?: string,
  ) {
    super(message);
    this.name = "ParseError";
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────

/**
 * Extract generation number from a directory name.
 * Format: genNN_name (e.g. gen01_第1世 → 1)
 */
function extractGenerationNumber(dirName: string): number | null {
  const match = dirName.match(/^gen(\d+)_.*/);
  if (!match) return null;
  return parseInt(match[1], 10);
}

/**
 * Validate a generation directory name matches genNN_name format.
 */
function isValidGenerationDir(dirName: string): boolean {
  return /^gen\d{2}_.+$/.test(dirName);
}

// ─── Parsing Functions ────────────────────────────────────────────────────

/**
 * Parse a single generation directory.
 *
 * Reads genDirPath/persons.toml, extracts generation number from directory name,
 * validates data with Zod schemas, and returns a Generation structure.
 *
 * Returns null if the directory doesn't contain a valid persons.toml.
 * Throws ParseError on malformed TOML or validation failures.
 */
export function parseGenerationDirectory(genDirPath: string): GenerationData | null {
  const dirName = basename(genDirPath);
  const generationNum = extractGenerationNumber(dirName);

  if (generationNum === null) {
    throw new ParseError(
      `Invalid generation directory name: "${dirName}". Expected format: genNN_name`,
      genDirPath,
    );
  }

  const personsFile = join(genDirPath, "persons.toml");
  if (!existsSync(personsFile)) {
    return null;
  }

  let raw: string;
  try {
    raw = readFileSync(personsFile, "utf-8");
  } catch (err) {
    throw new ParseError(
      `Failed to read file: ${personsFile}`,
      personsFile,
    );
  }

  let tomlData: Record<string, unknown>;
  try {
    tomlData = parseToml(raw) as Record<string, unknown>;
  } catch (err) {
    throw new ParseError(
      `Malformed TOML in ${personsFile}: ${(err as Error).message}`,
      personsFile,
    );
  }

  // ── Parse meta ──────────────────────────────────────────────────────
  const metaRaw = (tomlData.meta ?? {}) as Record<string, unknown>;
  const meta: GenerationMeta = {
    generation_name: (metaRaw.generation_name as string) || `第${generationNum}世`,
    character: metaRaw.character as string | undefined,
    notes: metaRaw.notes as string | undefined,
  };

  // ── Parse persons ───────────────────────────────────────────────────
  const personsRaw = (tomlData.persons ?? []) as Record<string, unknown>[];
  const persons: Person[] = [];

  for (const rawPerson of personsRaw) {
    const result = PersonSchema.safeParse(rawPerson);
    if (!result.success) {
      throw new ParseError(
        `Person validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        personsFile,
      );
    }
    persons.push(result.data);
  }

  // ── Parse relationships ─────────────────────────────────────────────
  const relationshipsRaw = (tomlData.relationships ?? []) as Record<string, unknown>[];
  const relationships: Relationship[] = [];

  for (const rawRel of relationshipsRaw) {
    const result = RelationshipSchema.safeParse(rawRel);
    if (!result.success) {
      throw new ParseError(
        `Relationship validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        personsFile,
      );
    }
    relationships.push(result.data);
  }

  // ── Parse unions（婚配单元） ────────────────────────────────────────
  const unionsRaw = (tomlData.unions ?? []) as Record<string, unknown>[];
  const unions: Union[] = [];
  for (const rawUnion of unionsRaw) {
    const result = UnionSchema.safeParse(rawUnion);
    if (!result.success) {
      throw new ParseError(
        `Union validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        personsFile,
      );
    }
    unions.push(result.data);
  }

  // ── Parse child_links（子女挂靠） ──────────────────────────────────
  const childLinksRaw = (tomlData.child_links ?? []) as Record<string, unknown>[];
  const childLinks: ChildLink[] = [];
  for (const rawLink of childLinksRaw) {
    const result = ChildLinkSchema.safeParse(rawLink);
    if (!result.success) {
      throw new ParseError(
        `ChildLink validation error: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        personsFile,
      );
    }
    childLinks.push(result.data);
  }

  return {
    number: generationNum,
    dirName,
    generationName: meta.generation_name,
    character: meta.character,
    notes: meta.notes,
    persons,
    relationships,
    unions,
    childLinks,
  };
}

/**
 * Parse a genealogy.yaml config file.
 */
export function parseGenealogyYaml(yamlPath: string): GenealogyConfig {
  if (!existsSync(yamlPath)) {
    throw new ParseError(`Config file not found: ${yamlPath}`, yamlPath);
  }

  let raw: string;
  try {
    raw = readFileSync(yamlPath, "utf-8");
  } catch (err) {
    throw new ParseError(
      `Failed to read config file: ${yamlPath}`,
      yamlPath,
    );
  }

  // smol-toml's parse handles YAML-like key-value structures
  // For proper YAML parsing we use a simple approach since the format is simple
  let config: GenealogyConfig;
  try {
    // Try parsing as TOML first (smol-toml can handle simple key-value configs)
    const parsed = parseToml(raw) as Record<string, unknown>;
    config = parsed as unknown as GenealogyConfig;
  } catch {
    // Fallback: manual parse for simple YAML
    config = parseSimpleYaml(raw);
  }

  if (!config.project?.name) {
    throw new ParseError(
      "genealogy.yaml must contain a project.name field",
      yamlPath,
    );
  }

  return config;
}

/**
 * Simple YAML parser for genealogy.yaml (flat structure only).
 */
function parseSimpleYaml(raw: string): GenealogyConfig {
  const result: Record<string, unknown> = {};
  let currentKey: string[] = [];

  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const indent = line.search(/\S/);
    const colonIdx = trimmed.indexOf(":");

    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();

    // Adjust nesting based on indentation
    if (indent === 0) {
      currentKey = [key];
    } else {
      currentKey = currentKey.slice(0, Math.floor(indent / 2));
      currentKey.push(key);
    }

    if (value === "" || value === "'" || value === '"') {
      // Nested object, set empty string as placeholder
      setNestedValue(result, currentKey, "");
    } else {
      setNestedValue(result, currentKey, value.replace(/^['"]|['"]$/g, ""));
    }
  }

  return result as unknown as GenealogyConfig;
}

function setNestedValue(obj: Record<string, unknown>, keys: string[], value: string): void {
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!(keys[i] in current) || typeof current[keys[i]] !== "object") {
      current[keys[i]] = {};
    }
    current = current[keys[i]] as Record<string, unknown>;
  }
  current[keys[keys.length - 1]] = value;
}

/**
 * Scan a project directory for all genNN_* directories and parse each one.
 */
export function parseProject(projectPath: string): ProjectData {
  if (!existsSync(projectPath)) {
    throw new ParseError(`Project path does not exist: ${projectPath}`, projectPath);
  }

  // Parse config
  const yamlPath = join(projectPath, "genealogy.yaml");
  let genealogyConfig: GenealogyConfig;
  try {
    genealogyConfig = parseGenealogyYaml(yamlPath);
  } catch (err) {
    throw new ParseError(
      `Failed to parse project config: ${(err as Error).message}`,
      yamlPath,
    );
  }

  // Scan generation directories
  let entries: string[];
  try {
    entries = readdirSync(projectPath);
  } catch (err) {
    throw new ParseError(
      `Failed to read project directory: ${projectPath}`,
      projectPath,
    );
  }

  const genDirs = entries
    .filter((entry) => isValidGenerationDir(entry))
    .sort(); // Natural sort by name (gen01 < gen02 < ...)

  const generations: GenerationData[] = [];

  for (const dirName of genDirs) {
    const genDirPath = join(projectPath, dirName);
    const generation = parseGenerationDirectory(genDirPath);
    if (generation !== null) {
      generations.push(generation);
    }
  }

  return {
    generations,
    projectPath,
    genealogyConfig,
  };
}

// ─── Template Generation ──────────────────────────────────────────────────

/**
 * Create a TOML template file in the specified generation directory.
 *
 * Writes a persons.toml with annotated example data for the given generation.
 */
export function createTemplateToml(
  genDir: string,
  generationNum: number,
  generationName?: string,
  character = "",
): void {
  const dirName = basename(genDir);
  const genStr = generationNum.toString().padStart(2, "0");
  const nextGenStr = (generationNum + 1).toString().padStart(2, "0");
  const name = generationName || `第${generationNum}世`;

  // Ensure directory exists
  mkdirSync(genDir, { recursive: true });
  mkdirSync(join(genDir, "resources"), { recursive: true });

  const template = `# ${dirName}/persons.toml
# ================================
# 族谱数据文件 - 第${generationNum}世代（关系独立化格式）
# 维护说明：
# - ID格式：gen{世代}_{姓名拼音}_{序号}
# - 个人信息和关系信息分离
# - 关系通过 [[relationships]] 区块独立定义
# ================================

[meta]
generation_name = "${name}"
character = "${character}"               # 字辈（可选）
notes = ""                   # 备注（可选）

# ================================
# 人物列表（纯个人信息）
# ================================
# 新世代为空模板，在此添加人物。字段参考（取消注释后填入）：
# [[persons]]
# id = "gen${genStr}_zhangsan_001"
# name = "张三"
# gender = "male"              # male/female
# birth_year = 1900           # 公历年，可选
# death_year = 1980           # 公历年，可选
# story = "这里写人物故事"      # 人物故事，可选
# photos = ["resources/zhangsan.jpg"]
# courtesy_name = "字德明"      # 字号（可选）
# married_to = "适赵氏"          # 出嫁信息（可选）
# birth_order = 1             # 排行（可选）
# birth_order_text = "长子"    # 排行文字（可选）

# ================================
# 关系列表（独立定义所有关系）
# ================================
# 示例（配偶）：
# [[relationships]]
# type = "spouse"
# person1 = "gen${genStr}_zhangsan_001"
# person2 = "gen${genStr}_lishi_001"
# notes = "夫妻关系"

# 示例（亲子）：
# [[relationships]]
# type = "parent_child"
# parent = "gen${genStr}_zhangsan_001"
# child = "gen${nextGenStr}_zhangwen_001"
# notes = "父子关系"

# 示例（出嗣）：
# [[relationships]]
# type = "adoption_out"
# biological_parent = "gen${genStr}_biological_father"
# adoptive_parent = "gen${genStr}_adoptive_father"
# adoptive_child = "gen${nextGenStr}_child_001"
# notes = "某某从生父出嗣给养父"

# 示例（兄弟姐妹）：
# [[relationships]]
# type = "sibling"
# person1 = "gen${genStr}_brother1"
# person2 = "gen${genStr}_brother2"
# notes = "兄弟关系"
`;

  const personsFile = join(genDir, "persons.toml");
  writeFileSync(personsFile, template, "utf-8");
}
