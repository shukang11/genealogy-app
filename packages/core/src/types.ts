/**
 * Unified cross-module type hub.
 *
 * All shared types for the genealogy core package live here.
 * Import from this file instead of individual modules to avoid
 * duplication and circular dependencies.
 *
 * Uses `import type` for Person/Relationship from models.ts to
 * prevent circular dependency issues.
 */

import type { Person, Relationship, Union, ChildLink } from "./models";

// ─── Generation Meta ───────────────────────────────────────────────────────

/** TOML-level metadata for a generation (from [meta] section in persons.toml). */
export interface GenerationMeta {
  generation_name: string;
  character?: string;
  notes?: string;
}

// ─── Generation Data (Unified) ─────────────────────────────────────────────

/**
 * Canonical generation-level data structure.
 *
 * Unifies `parser.Generation` (generationNumber, generationName, character,
 * notes) and `validator.GenerationData` (number, dirName) into a single type.
 */
export interface GenerationData {
  /** Generation ordinal number (e.g. 1 for gen01). */
  number: number;
  /** Directory name (e.g. "gen01_第一世"). */
  dirName: string;
  /** Human-readable generation name (e.g. "第一世"). */
  generationName: string;
  /** Representative character for this generation. */
  character?: string;
  /** Additional notes about this generation. */
  notes?: string;
  /** Person records belonging to this generation. */
  persons: Person[];
  /** Legacy relationship records belonging to this generation（待删除：见 note 的 socket）。 */
  relationships: Relationship[];
  /** 婚配单元（写在本代）：指向下一代的子女。 */
  unions?: Union[];
  /** 子女挂靠：把下一代的子女挂到本代的单元上。 */
  childLinks?: ChildLink[];
}

// ─── Project Config ────────────────────────────────────────────────────────

/** Project configuration parsed from genealogy.yaml. */
export interface GenealogyConfig {
  project: {
    name: string;
    /** 封面/出版物谱题；缺省时回退 name（工程名可保持为目录标识）。 */
    title?: string;
    description?: string;
    version?: string;
  };
  output?: {
    html?: {
      template?: string;
      theme?: string;
    };
  };
}

// ─── Project Data ──────────────────────────────────────────────────────────

/** Canonical project-level data aggregating all parsed generations and config. */
export interface ProjectData {
  /** All parsed generations. */
  generations: GenerationData[];
  /** Absolute path to the project root. */
  projectPath: string;
  /** Parsed genealogy configuration. */
  genealogyConfig: GenealogyConfig;
}

// ─── Validation ────────────────────────────────────────────────────────────

/** A single validation result entry produced by the Validator. */
export interface ValidationResult {
  /** Validation level (1=Structure, 2=Integrity, 3=Consistency). */
  level: number;
  /** Severity category. */
  type: "error" | "warning" | "info";
  /** Optional classification (e.g. "resources") for grouped reporting. */
  category?: string;
  /** Human-readable validation message. */
  message: string;
  /** Optional file or directory path related to this result. */
  path?: string;
}

// ─── Relationship Resolution ───────────────────────────────────────────────

/** Parsed adoption_out record used for filtering sibling inference. */
export interface AdoptionRecord {
  /** ID of the biological parent. */
  biologicalParent: string;
  /** ID of the adoptive parent. */
  adoptiveParent: string;
  /** ID of the adopted child. */
  adoptiveChild: string;
}

/** Result returned by relationship resolution. */
export interface ResolveResult {
  /** Enriched relationships (original + inferred). */
  relationships: Relationship[];
  /** Warnings encountered during resolution. */
  warnings: string[];
}

// ─── Template / Rendering ──────────────────────────────────────────────────

/** Flat representation of a generation for template rendering. */
export interface GenerationGroup {
  /** Generation ordinal number. */
  number: number;
  /** Human-readable generation name. */
  name: string;
  /** Persons in this generation. */
  persons: Person[];
}

/** Data structure passed to template renderers. */
export interface TemplateData {
  /** Project info. */
  project: { name: string; title?: string; description: string; version?: string };
  /** All generations grouped for rendering. */
  generations: GenerationGroup[];
  /** Flat list of all persons across all generations. */
  allPersons: Person[];
  /** Flat list of all relationships across all generations. */
  allRelationships: Relationship[];
  /** Total number of persons in the project. */
  totalPersons: number;
  /** Total number of generations in the project. */
  totalGenerations: number;
  /** Total number of relationships in the project. */
  totalRelationships: number;
}

/** A single output file produced by a renderer or plugin. */
export interface OutputFile {
  /** Relative output path. */
  path: string;
  /** File content as a string. */
  content: string;
}

/** Plugin interface for generating output artifacts. */
export interface OutputPlugin {
  /** Unique plugin name. */
  name: string;
  /** Short description of what the plugin does. */
  description: string;
  /** Generate output files from arbitrary data and options. */
  generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }>;
}

/** Template renderer interface. */
export interface TemplateRenderer {
  /** Render a named template with the provided data. */
  render(templateName: string, data: TemplateData): string;
}

// ─── Data Source ───────────────────────────────────────────────────────────

/** Abstract data access interface for genealogy projects. */
export interface DataSource {
  /** List all generations in the project. */
  listGenerations(): Promise<GenerationMeta[]>;

  /** Load a single generation by its ordinal number. */
  loadGeneration(genNumber: number): Promise<GenerationData>;

  /** Save or replace a generation's data. */
  saveGeneration(genNumber: number, gen: GenerationData): Promise<void>;
}
