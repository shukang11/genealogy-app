/**
 * DataSource interface — abstract data access for genealogy projects.
 *
 * Supports TOML file system as default implementation (TomlDataSource).
 * Future implementations: SQLite, JSON, REST API.
 */

import type { Generation, GenerationMeta } from "./parser";

export interface DataSource {
  /** List all generations in the project. */
  listGenerations(): Promise<GenerationMeta[]>;

  /** Load a single generation by its index number. */
  loadGeneration(genNumber: number): Promise<Generation>;

  /** Save/replace a generation's data. */
  saveGeneration(genNumber: number, gen: Generation): Promise<void>;
}

export type { GenerationMeta } from "./parser";
