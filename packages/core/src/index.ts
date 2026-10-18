/**
 * Genealogy Core
 *
 * Core data models, validation, and project management.
 */

export * from "./models";
export * from "./id-manager";

// Unified types from types.ts (canonical cross-module type hub)
export type {
  ProjectData,
  GenerationData,
  GenerationMeta,
  GenealogyConfig,
  ValidationResult,
  AdoptionRecord,
  ResolveResult,
  TemplateData,
  GenerationGroup,
} from "./types";

// Parser exports (functions only)
export { ParseError, parseGenerationDirectory, parseGenealogyYaml, parseProject, createTemplateToml } from "./parser";

// Display helpers
export { generationLabel } from "./generation-label";

// Single source of truth for the tool version (root package.json)
export { TOOL_VERSION } from "./version";

// Validator exports
export { Validator } from "./validator";

// Relationship resolver exports
export { RelationshipResolver } from "./relationship-resolver";

// Data source exports
export { TomlDataSource } from "./datasource";
export type { DataSource } from "./datasource";

// Resource exports
export { ResourceManager } from "./resources";

// Generator exports
export { Generator } from "./generator";
export type { FamilyTreeData } from "./generator";

// Output plugin exports
export { HtmlOutputPlugin } from "./output/html-plugin";
export { PdfOutputPlugin } from "./output/pdf-plugin";

// Project export
export { Project } from "./project";
