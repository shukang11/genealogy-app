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
import { PersonSchema, UnionSchema, ChildLinkSchema } from "./models";
import type { Person, Relationship, Union, ChildLink } from "./models";
import { deriveRelationships } from "./union-derive";
import { familyToProjectData } from "./family-to-project";
import { hasFamilyFile, loadFamily } from "./load";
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

  // 旧格式已移除：关系不再是输入，只由 [[unions]] + [[child_links]] 推导
  if (Array.isArray(tomlData.relationships) && tomlData.relationships.length > 0) {
    throw new ParseError(
      "[[relationships]] 已移除：请改写为 [[unions]] + [[child_links]]（见 docs/topics/data-model/）",
      personsFile,
    );
  }
  const relationships: Relationship[] = [];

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
 *
 * 项目里存在 `family.toml` 时优先读它（单文件布局），并适配成旧内存形状；
 * 没有才扫世代目录。两边都在时单文件优先，旧目录不再参与。
 */
export function parseProject(projectPath: string): ProjectData {
  if (!existsSync(projectPath)) {
    throw new ParseError(`Project path does not exist: ${projectPath}`, projectPath);
  }

  if (hasFamilyFile(projectPath)) {
    return familyToProjectData(loadFamily(projectPath), projectPath);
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

  // 单元 → 派生关系：按「父辈世代」归属，与旧约定一致；渲染层只读这个字段
  const derived = deriveRelationships(generations);
  const genOfPerson = new Map<string, number>();
  for (const gen of generations) for (const p of gen.persons) genOfPerson.set(p.id, gen.number);
  for (const rel of derived.relationships) {
    const anchor =
      rel.type === "spouse" ? rel.person1 :
      rel.type === "adoption_out" ? rel.biological_parent :
      rel.parent;
    const genNumber = genOfPerson.get(anchor);
    const target = generations.find((g) => g.number === genNumber);
    (target ?? generations[0])?.relationships.push(rel);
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
# 族谱数据文件 - 第${generationNum}世代（婚配单元格式）
# 维护说明：
# - ID 唯一即可、不复用；建议 gen{世代}_{拼音}_{序号}
# - 人只写个人信息；关系由 [[unions]]（夫妻）与 [[child_links]]（子女）表达
# - 关系写在本代（父辈）文件里，child_links 指向下一代
# ================================

[meta]
generation_name = "${name}"
character = "${character}"               # 字辈（可选）
notes = ""                   # 备注（可选）

# ================================
# 人物列表（纯个人信息）
# ================================
# [[persons]]
# id = "gen${genStr}_zhangsan_001"
# name = "张三"
# gender = "male"              # male/female（配氏也要给）
# birth_text = "光緒甲辰"       # 偏历原文（可选）
# courtesy_name = "德明"        # 字（可选）
# given_name = ""               # 配氏本名（可选）
# origin = ""                   # 出身 / 迁自（可选）
# residence = ""                # 居住地（可选）
# gaps = ["dates"]              # 谱上确实缺的项（可选）
# status = ["only_name"]        # 谱上状态（可选）
# uncertain = []                # 存疑 / 候选字（可选）
# photos = ["resources/zhangsan.jpg"]

# ================================
# 婚配单元（一对配偶，写在本代）
# ================================
# [[unions]]
# id = "u_0001"
# husband = "gen${genStr}_zhangsan_001"
# wife = "gen${genStr}_lishi_001"
# order = 1                     # 元配 1、继配 2…
# kind = "marriage"             # marriage | concubinage | married_out | unknown

# ================================
# 子女挂靠（本代单元 → 下一代子女）
# ================================
# [[child_links]]
# union = "u_0001"
# child = "gen${nextGenStr}_zhangwen_001"
# kind = "biological"           # biological | adoptive（兼祧写多条 adoptive）
`;

  const personsFile = join(genDir, "persons.toml");
  writeFileSync(personsFile, template, "utf-8");
}
