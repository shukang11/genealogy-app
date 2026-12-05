/**
 * 项目门面：维护台与 CLI 用的只读视图 + 生命周期。
 *
 * 实现全部落在单文件 `family.toml`（`family.ts` / `load.ts` / `family-project.ts`）。
 * 编辑操作走 `family-edit.ts`（纯函数），落盘由调用方 `writeFamily()`。
 */
import { join } from "node:path";
import { loadFamily, FAMILY_FILE } from "./load";
import { familyStats, validateFamily, writeFamily, type Family, type FamilyIssue } from "./family";
import { personsOf, relationshipsOf, templateDataFromFamily } from "./family-to-template";
import {
  createFamilyProject,
  deleteFamilyProject,
  readFamilyMetadata,
  updateFamilyMetadata,
  type ProjectMetadata,
} from "./family-project";
import type { Person, Relationship, TemplateData, ValidationResult } from "./types";
import { relationsOfPerson, type PersonRelations } from "./person-relations";

/** 世代视图（维护台既有契约的字段名）。 */
export type ProjectGeneration = {
  number: number;
  dirName: string;
  generationName: string;
  character?: string;
  persons: Person[];
  relationships: Relationship[];
};

export class Project {
  private family: Family | null = null;
  private issues: FamilyIssue[] = [];

  constructor(private projectPath: string) {}

  exists(): boolean {
    try {
      this.family = loadFamily(this.projectPath);
      return true;
    } catch {
      return false;
    }
  }

  createProject(name: string, title?: string): boolean {
    return createFamilyProject(this.projectPath, { name, title: title || name });
  }

  updateMetadata(name: string, _description = "", title?: string): boolean {
    return updateFamilyMetadata(this.projectPath, { name, title: title ?? name });
  }

  deleteProject(): boolean {
    return deleteFamilyProject(this.projectPath);
  }

  getMetadata(): ProjectMetadata {
    return readFamilyMetadata(this.projectPath);
  }

  /** 装载：解析 + 5 条校验。`tolerateErrors` 时只记录不拦（generate 用）。 */
  load(options: { tolerateErrors?: boolean } = {}): TemplateData {
    const family = loadFamily(this.projectPath);
    this.family = family;
    this.issues = validateFamily(family);
    const errors = this.issues.filter((i) => i.level === "error");
    if (errors.length > 0 && options.tolerateErrors !== true) {
      throw new Error(
        `Project validation failed with ${errors.length} error(s):\n${errors.map((e) => `  - ${e.message}`).join("\n")}`,
      );
    }
    return templateDataFromFamily(family);
  }

  getValidationResults(): ValidationResult[] {
    if (this.issues.length === 0) this.issues = validateFamily(this.currentFamily());
    return this.issues.map((i) => ({ level: 1, type: i.level, message: i.message, path: i.id }));
  }

  getAllPersons(): Person[] {
    return personsOf(this.currentFamily());
  }

  getAllRelationships(): Relationship[] {
    return relationshipsOf(this.currentFamily());
  }

  /** 按世代分组（关系挂在父辈那一代，与旧契约一致）。 */
  getGenerations(): ProjectGeneration[] {
    const family = this.currentFamily();
    const persons = personsOf(family);
    const relationships = relationshipsOf(family);
    const genOf = new Map<string, number>();
    for (const gen of family.g) for (const p of gen.p) genOf.set(p.id, gen.n);

    return family.g.map((gen) => {
      const genPersons = persons.filter((p) => genOf.get(p.id) === gen.n);
      const ids = new Set(genPersons.map((p) => p.id));
      const genRelationships = relationships.filter((rel) => {
        const anchor =
          rel.type === "parent_child" || rel.type === "adoption"
            ? rel.parent
            : rel.type === "spouse" || rel.type === "sibling"
              ? rel.person1
              : rel.biological_parent;
        return anchor !== undefined && ids.has(anchor);
      });
      return {
        number: gen.n,
        dirName: `gen${String(gen.n).padStart(2, "0")}`,
        generationName: gen.name ?? `第${gen.n}世`,
        character: gen.char,
        persons: genPersons,
        relationships: genRelationships,
      };
    });
  }

  getGenerationCount(): number {
    return this.currentFamily().g.length;
  }

  getPersonCount(): number {
    return this.currentFamily().g.reduce((n, g) => n + g.p.length, 0);
  }

  getRelationshipCount(): number {
    return relationshipsOf(this.currentFamily()).length;
  }

  /** 一个人的亲属视图（父母/配偶/子女/兄弟姐妹 + 标签）。 */
  relations(personId: string): PersonRelations {
    return relationsOfPerson(this.currentFamily(), personId);
  }

  getStats() {
    return familyStats(this.currentFamily());
  }

  /** 加一世：世代号必须连续（校验规则 1），只能加在末尾。 */
  addGeneration(n: number, name?: string, character?: string): boolean {
    const family = this.currentFamily();
    if (n !== family.g.length + 1) return false;
    family.g.push({
      n,
      name: name && name.trim() !== "" ? name.trim() : undefined,
      char: character && character.trim() !== "" ? character.trim() : undefined,
      p: [],
    });
    writeFamily(family, join(this.projectPath, FAMILY_FILE));
    this.issues = [];
    return true;
  }

  /** 删一世：只允许删「没有人」的最后一世。 */
  deleteGeneration(n: number): boolean {
    const family = this.currentFamily();
    const gen = family.g.find((g) => g.n === n);
    if (!gen || gen.p.length > 0 || n !== family.g.length) return false;
    family.g = family.g.filter((g) => g.n !== n);
    writeFamily(family, join(this.projectPath, FAMILY_FILE));
    this.issues = [];
    return true;
  }

  private currentFamily(): Family {
    if (!this.family) this.family = loadFamily(this.projectPath);
    return this.family;
  }
}
