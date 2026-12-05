/**
 * DataSource interface — abstract data access for genealogy projects.
 *
 * Supports TOML file system as default implementation (TomlDataSource).
 * Future implementations: SQLite, JSON, REST API.
 */

import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "smol-toml";
import type { Generation, GenerationMeta } from "./parser";
import { parseGenerationDirectory } from "./parser";
import type { GenerationData } from "./types";

export interface DataSource {
  /** List all generations in the project. */
  listGenerations(): Promise<GenerationMeta[]>;

  /** Load a single generation by its index number. */
  loadGeneration(genNumber: number): Promise<Generation>;

  /** Save/replace a generation's data. */
  saveGeneration(genNumber: number, gen: Generation): Promise<void>;
}

export type { GenerationMeta } from "./parser";

/**
 * TOML file system implementation of DataSource.
 *
 * Reads and writes generation data as persons.toml files under
 * genNN_* directories within a genealogy project.
 */
export class TomlDataSource implements DataSource {
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
  }

  /** List all generations found in the project directory. */
  async listGenerations(): Promise<GenerationMeta[]> {
    const entries = readdirSync(this.projectPath);
    const genDirs = entries
      .filter((e: string) => /^gen\d{2}_.+$/.test(e))
      .sort();

    const metas: GenerationMeta[] = [];

    for (const dirName of genDirs) {
      const genDirPath = join(this.projectPath, dirName);
      const genData = parseGenerationDirectory(genDirPath);
      if (genData) {
        metas.push({
          generation_name: genData.generationName,
          character: genData.character,
          notes: genData.notes,
        });
      }
    }

    return metas;
  }

  /** Load a single generation by its ordinal number. */
  async loadGeneration(genNumber: number): Promise<GenerationData> {
    const genDirPath = this._findGenDir(genNumber);
    const genData = parseGenerationDirectory(genDirPath);
    if (!genData) {
      throw new Error(`No generation data found in: ${genDirPath}`);
    }
    return genData;
  }

  /** Serialize generation data back to persons.toml. */
  async saveGeneration(genNumber: number, gen: GenerationData): Promise<void> {
    if (existsSync(join(this.projectPath, "family.toml"))) {
      throw new Error(
        "这个项目是单文件布局（family.toml），编辑器写回还没接。先用 CLI 或直接改 family.toml。",
      );
    }
    const genDirPath = this._findGenDir(genNumber);
    const personsFile = join(genDirPath, "persons.toml");

    const tomlObj = {
      meta: this._stripUndefined({
        generation_name: gen.generationName,
        character: gen.character,
        notes: gen.notes,
      }),
      persons: gen.persons.map((p) => this._stripUndefined(p as unknown as Record<string, unknown>)),
      unions: (gen.unions ?? []).map((u) => this._stripUndefined(u as unknown as Record<string, unknown>)),
      child_links: (gen.childLinks ?? []).map((l) => this._stripUndefined(l as unknown as Record<string, unknown>)),
    };

    const tomlStr = stringify(tomlObj);
    writeFileSync(personsFile, tomlStr, "utf-8");
  }

  // ── private helpers ──────────────────────────────────────────────────

  /** Resolve the genNN_* directory path for a given generation number. */
  private _findGenDir(genNumber: number): string {
    const entries = readdirSync(this.projectPath);
    const genStr = genNumber.toString().padStart(2, "0");
    const prefix = `gen${genStr}_`;
    const match = entries.find((e: string) => e.startsWith(prefix) && /^gen\d{2}_.+$/.test(e));

    if (!match) {
      throw new Error(
        `Generation ${genNumber} directory not found in: ${this.projectPath}`,
      );
    }

    return join(this.projectPath, match);
  }

  /** Remove undefined fields from a flat object for clean TOML output. */
  private _stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        result[key] = value;
      }
    }
    return result as Partial<T>;
  }
}
