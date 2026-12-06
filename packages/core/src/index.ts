/**
 * Genealogy Core — 公开接口面。
 *
 * 一个项目 = 一个 `family.toml`。这里就是全部对外面：
 * 格式与校验（`family`）、渲染上下文（`family-to-template`）、装载（`load`）、
 * 写操作（`family-edit`）、生命周期（`family-project`）、门面（`project`）、输出（`output/*`）。
 */

export * from "./family";

export { personsOf, relationshipsOf, templateDataFromFamily } from "./family-to-template";
export { relationsOfPerson } from "./person-relations";
export type { PersonRelations, ParentLabel } from "./person-relations";

export { FAMILY_FILE, hasFamilyFile, loadFamily, loadIssues, loadProject, loadTemplateData } from "./load";
export type { LoadedProject } from "./load";

export {
  FamilyEditError,
  addPerson,
  addPersonWithRelations,
  addRelation,
  addRelative,
  nextPersonId,
  removePerson,
  removeRelation,
  slugify,
  updatePerson,
} from "./family-edit";
export type {
  AddedPersonSummary,
  AddedRelationSummary,
  AddPersonWithRelationsResult,
  AddPersonWithRelationsSpec,
  AddRelativeResult,
  AddRelativeSpec,
  DraftPerson,
  DraftRelation,
  NewPerson,
  PersonPatch,
  RelationInput,
  RelativeTarget,
} from "./family-edit";

export {
  createFamilyProject,
  deleteFamilyProject,
  readFamilyMetadata,
  updateFamilyMetadata,
} from "./family-project";
export type { ProjectMetadata } from "./family-project";

export { Project } from "./project";
export type { ProjectGeneration } from "./project";

export { generationLabel } from "./generation-label";
export { TOOL_VERSION } from "./version";
export { ResourceManager } from "./resources";

export { HtmlOutputPlugin } from "./output/html-plugin";
export { PdfOutputPlugin } from "./output/pdf-plugin";
export { runOutputPlugins } from "./output/runner";

export type {
  Person,
  Relationship,
  ValidationResult,
  GenerationGroup,
  TemplateData,
  TemplateRenderer,
  OutputFile,
  OutputPlugin,
} from "./types";
