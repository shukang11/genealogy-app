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

// 单文件格式（family.toml）：一个项目 = 一个文件
export {
  FamilyParseError,
  familyStats,
  indexFamily,
  parseFamily,
  serializeFamily,
  validateFamily,
  writeFamily,
} from "./family";
export type { Family, FamilyIndex, FamilyIssue, Generation, Person, Sex } from "./family";

// 单文件模型 → 渲染上下文（切换数据来源期间的兼容层）
export { personsOf, relationshipsOf, templateDataFromFamily } from "./family-to-template";

// 单文件模型的写操作（纯函数，每个操作一次改一处）
export {
  FamilyEditError,
  addPerson,
  addRelation,
  nextPersonId,
  removePerson,
  removeRelation,
  slugify,
  updatePerson,
} from "./family-edit";
export type { NewPerson, PersonPatch, RelationInput } from "./family-edit";

// 单文件项目装载（CLI 与维护台的统一入口）
export { FAMILY_FILE, hasFamilyFile, loadFamily, loadProject } from "./load";
export type { LoadedProject } from "./load";
export { familyToProjectData } from "./family-to-project";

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
