/**
 * Project — orchestrates all core modules for a genealogy project.
 *
 * Lifecycle:
 *   1. Construct with a project path (no I/O)
 *   2. Call load() to parse, validate, and resolve relationships
 *   3. Use query methods (getAllPersons, getGenerationCount, etc.)
 *
 * Aligns with genealogy/core/project.py
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseProject, createTemplateToml } from "./parser";
import { hasFamilyFile, loadFamily } from "./load";
import { validateFamily } from "./family";
import type { DataSource } from "./datasource";
import { TomlDataSource } from "./datasource";
import type { ProjectData } from "./types";
import type { Person, Relationship } from "./models";
import { Validator } from "./validator";
import { TOOL_VERSION } from "./version";
import type { ValidationResult } from "./validator";
import { RelationshipResolver } from "./relationship-resolver";
import type { ResolveResult } from "./relationship-resolver";

export class Project {
  private projectPath: string;
  private dataSource: DataSource;
  private data: ProjectData | null = null;
  private validationResults: ValidationResult[] = [];

  constructor(projectPath: string, dataSource?: DataSource) {
    this.projectPath = projectPath;
    this.dataSource = dataSource ?? new TomlDataSource(projectPath);
  }

  /**
   * Check whether the project directory contains a genealogy.yaml file.
   */
  /**
   * Check whether the project directory contains a project file.
   *
   * 单文件布局是 `family.toml`；旧布局是 `genealogy.yaml` + 世代目录。
   */
  exists(): boolean {
    return existsSync(join(this.projectPath, "family.toml")) || existsSync(join(this.projectPath, "genealogy.yaml"));
  }

  /**
   * Create a new genealogy project.
   *
   * Creates the project directory, genealogy.yaml config file,
   * and a first-generation template (gen01).
   *
   * Returns false if the directory already exists.
   */
  createProject(name: string, description = ""): boolean {
    if (existsSync(this.projectPath)) {
      return false;
    }

    // gen01 is the founder generation: directory keeps a project-name shorthand
    // (matches the iniBook prototype `gen01_张氏`), but the TOML generation_name
    // is the fixed title 「始祖」 — never the project name.
    const gen1DirName = `gen01_${name || "始祖"}`;

    try {
      mkdirSync(this.projectPath, { recursive: true });

      // Write genealogy.yaml
      const yamlContent = [
        "project:",
        `  name: "${name}"`,
        description ? `  description: "${description}"` : "",
        `  version: "${TOOL_VERSION}"`,
        "",
        "output:",
        "  html:",
        '    template: "modern"',
        '    theme: "default"',
        "",
      ]
        .filter((line) => line !== "")
        .join("\n");
      writeFileSync(join(this.projectPath, "genealogy.yaml"), yamlContent, "utf-8");

      // Create first generation template (founder generation, named 始祖)
      const gen1Dir = join(this.projectPath, gen1DirName);
      createTemplateToml(gen1Dir, 1, "始祖");

      return true;
    } catch (err) {
      console.error("Project creation failed:", err);
      return false;
    }
  }

  /**
   * Add a TOML generation directory with template file.
   *
   * Creates a genNN_name directory containing a persons.toml template.
   * Returns false if the generation directory already exists.
   */
  addTomlGeneration(
    generationNum: number,
    name = "",
    character = "",
  ): boolean {
    // gen00 and below are invalid — generation 1 is the earliest (auto-created
    // at project init, so it can never be re-added either).
    if (generationNum < 1) return false;
    const genDirName = `gen${String(generationNum).padStart(2, "0")}_${name || `第${generationNum}世`}`;
    const genDir = join(this.projectPath, genDirName);

    if (existsSync(genDir)) {
      return false;
    }

    try {
      createTemplateToml(genDir, generationNum, name || `第${generationNum}世`, character);
      return true;
    } catch (err) {
      console.error("addTomlGeneration failed:", err);
      return false;
    }
  }

  /**
   * Update the project metadata (name / description / title) in
   * genealogy.yaml, preserving the existing `output:` section and version.
   * Returns false on write failure.
   *
   * `title`（封面谱题）为可选：不传则保留现状；传空串则移除该行（缺省回退 name）。
   */
  updateMetadata(name: string, description = "", title?: string): boolean {
    const yamlPath = join(this.projectPath, "genealogy.yaml");
    if (!existsSync(yamlPath)) return false;
    try {
      const lines = readFileSync(yamlPath, "utf-8").split("\n");
      let sawName = false;
      let sawTitle = false;
      const result = lines.map((line) => {
        const trimmed = line.trimStart();
        if (trimmed.startsWith("name:")) {
          sawName = true;
          return line.replace(/name:.*/, `name: "${name}"`);
        }
        if (trimmed.startsWith("description:")) {
          return description
            ? line.replace(/description:.*/, `description: "${description}"`)
            : `  # description: ""`;
        }
        if (title !== undefined && trimmed.startsWith("title:")) {
          sawTitle = true;
          return title ? line.replace(/title:.*/, `title: "${title}"`) : null;
        }
        return line;
      });
      if (!sawName) {
        const idx = result.findIndex((l) => l.trimStart().startsWith("project:"));
        result.splice(idx + 1, 0, `  name: "${name}"`);
      }
      if (title !== undefined && !sawTitle && title) {
        // 插到 description 之后（无 description 则插到 name 之后）
        let at = result.findIndex((l) => l?.trimStart().startsWith("description:"));
        if (at === -1) at = result.findIndex((l) => l?.trimStart().startsWith("name:"));
        result.splice(at + 1, 0, `  title: "${title}"`);
      }
      const clean = result.filter((l): l is string => l !== null);
      writeFileSync(yamlPath, clean.join("\n"), "utf-8");
      return true;
    } catch (err) {
      console.error("updateMetadata failed:", err);
      return false;
    }
  }

  /**
   * Delete the entire project directory. Destructive — the web layer must
   * confirm with the user first. Returns false if the project does not exist.
   */
  deleteProject(): boolean {
    if (!this.exists()) return false;
    try {
      rmSync(this.projectPath, { recursive: true, force: true });
      return true;
    } catch (err) {
      console.error("deleteProject failed:", err);
      return false;
    }
  }

  /**
   * Delete a generation directory from disk.
   *
   * Returns false if the generation does not exist.
   */
  deleteGeneration(generationNum: number): boolean {
    if (!this.data) return false;
    const genData = this.data.generations.find((g) => g.number === generationNum);
    if (!genData) return false;
    const genDir = join(this.projectPath, genData.dirName);
    if (!existsSync(genDir)) return false;
    try {
      rmSync(genDir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Load project data: parse, validate, and resolve relationships.
   *
   * Steps:
   *   1. Parse all generation directories and genealogy.yaml
   *   2. Validate the parsed data (L1 → L2 → L3)
   *   3. Resolve and infer relationships
   *
   * Returns the loaded ProjectData.
   * Throws if the project does not exist.
   */
  /**
   * Load project data: parse, validate, and resolve relationships.
   *
   * `tolerateErrors: true` 时校验问题只记录不拦（`generate` 用）：
   * 缺父这类数据空白不影响出成品，成品里那些人就落成该世的开头。
   * `validate` 这类门禁仍用默认值。
   *
   * Returns the loaded ProjectData.
   * Throws if the project does not exist.
   */
  load(options: { tolerateErrors?: boolean } = {}): ProjectData {
    if (!this.exists()) {
      throw new Error(
        `Project does not exist at: ${this.projectPath}. No family.toml or genealogy.yaml found.`,
      );
    }

    // Step 1 — parse（单文件布局优先）
    const parsed = parseProject(this.projectPath);
    this.data = parsed;

    // Step 2 — validate
    // 单文件布局走 5 条可判规则；旧布局仍走三层校验器（它查磁盘布局）
    const familyIssues = hasFamilyFile(this.projectPath) ? validateFamily(loadFamily(this.projectPath)) : [];
    this.validationResults = hasFamilyFile(this.projectPath)
      ? familyIssues.map((issue) => ({
          level: 1 as const,
          type: issue.level,
          message: issue.message,
          path: issue.id,
        }))
      : new Validator(parsed).validateProject();
    const errors = this.validationResults.filter((r) => r.type === "error");
    if (errors.length > 0 && options.tolerateErrors !== true) {
      throw new Error(
        `Project validation failed with ${errors.length} error(s):\n${errors.map((e) => `  - ${e.message}`).join("\n")}`,
      );
    }

    // Step 3 — resolve relationships
    const resolver = new RelationshipResolver();
    resolver.resolveAllRelationships(parsed);

    return parsed;
  }

  /**
   * Return the validation results computed during the last load().
   * Empty when load() has not run or failed.
   */
  getValidationResults(): ValidationResult[] {
    return this.validationResults;
  }

  /**
   * Return all persons across all generations.
   */
  getAllPersons(): Person[] {
    if (!this.data) return [];
    return this._flattenPersons(this.data.generations);
  }

  /**
   * Return all relationships across all generations.
   */
  getAllRelationships(): Relationship[] {
    if (!this.data) return [];
    return this._flattenRelationships(this.data.generations);
  }

  /**
   * Return all generation data.
   */
  getGenerations(): import("./types").GenerationData[] {
    if (!this.data) return [];
    return [...this.data.generations];
  }

  /**
   * Return the number of generations.
   */
  getGenerationCount(): number {
    if (!this.data) return 0;
    return this.data.generations.length;
  }

  /**
   * Return the total number of persons across all generations.
   */
  getPersonCount(): number {
    if (!this.data) return 0;
    return this.data.generations.reduce(
      (sum, gen) => sum + gen.persons.length,
      0,
    );
  }

  /**
   * Return the total number of relationships across all generations.
   */
  getRelationshipCount(): number {
    if (!this.data) return 0;
    return this.data.generations.reduce(
      (sum, gen) => sum + gen.relationships.length,
      0,
    );
  }

  /**
   * Return the project metadata from genealogy.yaml.
   */
  getMetadata(): { name: string; title?: string; description?: string; version?: string } {
    if (!this.data) {
      return { name: "" };
    }
    return { ...this.data.genealogyConfig.project };
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  private _flattenPersons(generations: import("./types").GenerationData[]): Person[] {
    return generations.flatMap((gen) => gen.persons);
  }

  private _flattenRelationships(generations: import("./types").GenerationData[]): Relationship[] {
    return generations.flatMap((gen) => gen.relationships);
  }
}
