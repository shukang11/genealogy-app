/**
 * Genealogy Core
 *
 * Core data models, validation, and project management.
 */

export * from "./models";
export * from "./id-manager";

// Parser exports (includes ProjectData, Generation, GenealogyConfig, etc.)
export type { GenerationMeta, Generation, GenealogyConfig } from "./parser";
export type { ProjectData as ParserProjectData } from "./parser";
export { ParseError, parseGenerationDirectory, parseGenealogyYaml, parseProject, createTemplateToml } from "./parser";

// Validator exports (includes its own ProjectData type)
export type { ValidationResult, GenerationData } from "./validator";
export type { ProjectData as ValidatorProjectData } from "./validator";
export { Validator } from "./validator";

// Relationship resolver exports (includes its own ProjectData type)
export type { AdoptionRecord, ResolveResult } from "./relationship-resolver";
export type { ProjectData as ResolverProjectData } from "./relationship-resolver";
export { RelationshipResolver } from "./relationship-resolver";

export type { OutputPlugin, OutputFile, GenerationGroup, TemplateData, TemplateRenderer } from "./models";
export type { DataSource, GenerationMeta } from "./datasource";
export * from "./generator";
export { Project } from "./project";
