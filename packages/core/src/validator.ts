/**
 * 数据验证器 — L1 (Project Structure) → L2 (Data Integrity) → L3 (Relationship Consistency)
 *
 * Each level gates the next: L2 only runs if L1 has no errors, L3 only if L2 has none.
 * Results are ordered by severity: errors first, then warnings, then info.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Person, Relationship, Union, ChildLink } from "./models";
import { IDManager } from "./id-manager";
import type { ProjectData, GenerationData, ValidationResult } from "./types";

// ── Helpers ─────────────────────────────────────────────────────────────────

const SEVERITY_ORDER: Record<ValidationResult["type"], number> = {
  error: 0,
  warning: 1,
  info: 2,
};

function orderBySeverity(results: ValidationResult[]): ValidationResult[] {
  return [...results].sort(
    (a, b) => SEVERITY_ORDER[a.type] - SEVERITY_ORDER[b.type],
  );
}

function hasErrors(results: ValidationResult[]): boolean {
  return results.some((r) => r.type === "error");
}

/** Collect all persons and relationships flat across generations. */
function flattenData(data: ProjectData): {
  allPersons: Person[];
  allRelationships: Relationship[];
  allUnions: (Union & { generation: number })[];
  allChildLinks: (ChildLink & { generation: number })[];
} {
  const allPersons: Person[] = [];
  const allRelationships: Relationship[] = [];
  const allUnions: (Union & { generation: number })[] = [];
  const allChildLinks: (ChildLink & { generation: number })[] = [];
  for (const gen of data.generations) {
    allPersons.push(...gen.persons);
    allRelationships.push(...gen.relationships);
    for (const u of gen.unions ?? []) allUnions.push({ ...u, generation: gen.number });
    for (const l of gen.childLinks ?? []) allChildLinks.push({ ...l, generation: gen.number });
  }
  return { allPersons, allRelationships, allUnions, allChildLinks };
}

// ── Validator ───────────────────────────────────────────────────────────────

export class Validator {
  private data: ProjectData;

  constructor(data: ProjectData) {
    this.data = data;
  }

  // ── Public API ────────────────────────────────────────────────────────

  /**
   * Run all three validation levels in sequence.
   * L2 only runs if L1 has no errors; L3 only if L2 has no errors.
   * Results are flattened and ordered by severity.
   */
  validateProject(): ValidationResult[] {
    const allResults: ValidationResult[] = [];

    const l1 = this.validateLevel1();
    allResults.push(...l1);

    if (!hasErrors(l1)) {
      const l2 = this.validateLevel2();
      allResults.push(...l2);

      if (!hasErrors(l2)) {
        const l3 = this.validateLevel3();
        allResults.push(...l3);
      }
    }

    return orderBySeverity(allResults);
  }

  /**
   * Validate that all person IDs referenced in relationships actually exist.
   */
  validateCrossReferences(): ValidationResult[] {
    const { allPersons, allRelationships } = flattenData(this.data);
    const personIds = new Set(allPersons.map((p) => p.id));
    const results: ValidationResult[] = [];

    for (const rel of allRelationships) {
      switch (rel.type) {
        case "parent_child": {
          if (!personIds.has(rel.parent)) {
            results.push({
              level: 3,
              type: "error",
              message: `亲子关系引用的父母不存在: ${rel.parent}`,
            });
          }
          if (rel.child && !personIds.has(rel.child)) {
            results.push({
              level: 3,
              type: "error",
              message: `亲子关系引用的子女不存在: ${rel.child}`,
            });
          }
          break;
        }
        case "spouse": {
          if (!personIds.has(rel.person1)) {
            results.push({
              level: 3,
              type: "error",
              message: `配偶关系引用的人物不存在: ${rel.person1}`,
            });
          }
          if (!personIds.has(rel.person2)) {
            results.push({
              level: 3,
              type: "error",
              message: `配偶关系引用的人物不存在: ${rel.person2}`,
            });
          }
          break;
        }
        case "adoption_out": {
          if (!personIds.has(rel.biological_parent)) {
            results.push({
              level: 3,
              type: "error",
              message: `出嗣关系引用的生父不存在: ${rel.biological_parent}`,
            });
          }
          if (!personIds.has(rel.adoptive_parent)) {
            results.push({
              level: 3,
              type: "error",
              message: `出嗣关系引用的养父不存在: ${rel.adoptive_parent}`,
            });
          }
          if (rel.adoptive_child && !personIds.has(rel.adoptive_child)) {
            results.push({
              level: 3,
              type: "error",
              message: `出嗣关系引用的子女不存在: ${rel.adoptive_child}`,
            });
          }
          break;
        }
        case "sibling": {
          if (!personIds.has(rel.person1)) {
            results.push({
              level: 3,
              type: "error",
              message: `兄弟关系引用的人物不存在: ${rel.person1}`,
            });
          }
          if (!personIds.has(rel.person2)) {
            results.push({
              level: 3,
              type: "error",
              message: `兄弟关系引用的人物不存在: ${rel.person2}`,
            });
          }
          break;
        }
        case "adoption": {
          if (!personIds.has(rel.parent)) {
            results.push({
              level: 3,
              type: "error",
              message: `收养关系引用的父母不存在: ${rel.parent}`,
            });
          }
          if (rel.child && !personIds.has(rel.child)) {
            results.push({
              level: 3,
              type: "error",
              message: `收养关系引用的子女不存在: ${rel.child}`,
            });
          }
          break;
        }
      }
    }

    return results;
  }

  /**
   * Detect orphaned records — persons with no relationship connections.
   * gen01 (generation 1) is exempt since founders naturally lack connecting
   * relationships (e.g. they have no recorded parents).
   */
  checkOrphanedRecords(): ValidationResult[] {
    const { allPersons, allRelationships } = flattenData(this.data);
    const results: ValidationResult[] = [];

    // Gather every ID referenced in *any* relationship field
    const connectedIds = new Set<string>();

    for (const rel of allRelationships) {
      const fields: (string | undefined)[] = [];      switch (rel.type) {
        case "parent_child":
          fields.push(rel.parent, rel.child);
          break;
        case "spouse":
          fields.push(rel.person1, rel.person2);
          break;
        case "adoption_out":
          fields.push(
            rel.biological_parent,
            rel.adoptive_parent,
            rel.adoptive_child,
          );
          break;
        case "sibling":
          fields.push(rel.person1, rel.person2);
          break;
        case "adoption":
          fields.push(rel.parent, rel.child);
          break;
      }
      for (const id of fields) {
        if (id) connectedIds.add(id);
      }
    }

    // 新模型：单元与挂靠同样算「有关系连接」
    for (const gen of this.data.generations) {
      for (const u of gen.unions ?? []) {
        if (u.husband) connectedIds.add(u.husband);
        if (u.wife) connectedIds.add(u.wife);
      }
      for (const link of gen.childLinks ?? []) {
        connectedIds.add(link.child);
      }
    }

    for (const person of allPersons) {
      if (connectedIds.has(person.id)) continue;

      // gen01 is exempt
      const parsed = IDManager.parseId(person.id);
      if (parsed && parsed.generation === 1) continue;

      results.push({
        level: 3,
        type: "warning",
        message: `孤儿记录: ${person.name} (${person.id}) 没有任何关系连接`,
        path: person.id,
      });
    }

    return results;
  }

  // ── L1: Project Structure ─────────────────────────────────────────────

  private validateLevel1(): ValidationResult[] {
    const results: ValidationResult[] = [];
    const { projectPath, generations } = this.data;

    // 1. Project directory exists
    if (!existsSync(projectPath)) {
      results.push({
        level: 1,
        type: "error",
        message: `项目目录不存在: ${projectPath}`,
        path: projectPath,
      });
      return results; // cannot continue
    }

    // 2. genealogy.yaml exists and is readable
    const yamlPath = join(projectPath, "genealogy.yaml");
    if (!existsSync(yamlPath)) {
      results.push({
        level: 1,
        type: "error",
        message: "缺少必需文件: genealogy.yaml",
        path: yamlPath,
      });
    } else {
      try {
        readFileSync(yamlPath, "utf-8");
      } catch {
        results.push({
          level: 1,
          type: "error",
          message: "genealogy.yaml 文件不可读",
          path: yamlPath,
        });
      }
    }

    // 3. At least one generation exists
    if (generations.length === 0) {
      results.push({
        level: 1,
        type: "error",
        message: "项目中没有找到任何世代数据",
      });
      return results;
    }

    // 4. Generation directory names match genNN_* pattern and contain persons.toml
    const genNumbers = generations.map(g => g.number).sort((a, b) => a - b);

    for (const genNum of genNumbers) {
      const prefix = `gen${String(genNum).padStart(2, "0")}_`;

      let entries;
      try {
        entries = readdirSync(projectPath, { withFileTypes: true });
      } catch {
        results.push({
          level: 1,
          type: "error",
          message: `无法读取项目目录: ${projectPath}`,
          path: projectPath,
        });
        return results;
      }

      const genDirs = entries.filter(
        (e) => e.isDirectory() && e.name.startsWith(prefix),
      );

      if (genDirs.length === 0) {
        results.push({
          level: 1,
          type: "error",
          message: `世代${genNum}目录不存在 (期望: ${prefix}*)`,
          path: join(projectPath, prefix),
        });
        continue;
      }

      for (const dir of genDirs) {
        const personsToml = join(projectPath, dir.name, "persons.toml");
        if (!existsSync(personsToml)) {
          results.push({
            level: 1,
            type: "error",
            message: `${dir.name} 缺少文件: persons.toml`,
            path: personsToml,
          });
        }
      }
    }

    // 5. Generation numbering continuity check
    let expected = 1;
    for (const genNum of genNumbers) {
      if (genNum !== expected) {
        results.push({
          level: 1,
          type: "error",
          message: `世代编号不连续: 缺少世代${expected}`,
        });
        break; // one gap is enough to report
      }
      expected = genNum + 1;
    }

    return results;
  }

  // ── L2: Data Integrity ────────────────────────────────────────────────

  private validateLevel2(): ValidationResult[] {
    const results: ValidationResult[] = [];
    const { allPersons } = flattenData(this.data);
    const seenIds = new Set<string>();

    if (allPersons.length === 0) {
      results.push({
        level: 2,
        type: "warning",
        message: "项目中没有人物数据",
      });
      return results;
    }

    for (const person of allPersons) {
      // 1. ID format
      const parsed = IDManager.parseId(person.id);
      if (!parsed) {
        results.push({
          level: 2,
          type: "error",
          message: `人物ID格式无效: ${person.id}`,
          path: person.id,
        });
      }

      // 2. ID uniqueness
      if (seenIds.has(person.id)) {
        results.push({
          level: 2,
          type: "error",
          message: `人物ID重复: ${person.id}`,
          path: person.id,
        });
      }
      seenIds.add(person.id);

      // 3. Required fields
      if (!person.name || !person.name.trim()) {
        results.push({
          level: 2,
          type: "error",
          message: `人物姓名为空: ${person.id}`,
          path: person.id,
        });
      }

      // 4. Birth / death year logic
      if (person.birth_year !== undefined) {
        if (person.birth_year < 1000 || person.birth_year > 2100) {
          results.push({
            level: 2,
            type: "warning",
            message: `出生年份不合理: ${person.name} (${person.birth_year})`,
            path: person.id,
          });
        }
      }

      if (person.death_year !== undefined) {
        if (person.death_year < 1000 || person.death_year > 2100) {
          results.push({
            level: 2,
            type: "warning",
            message: `死亡年份不合理: ${person.name} (${person.death_year})`,
            path: person.id,
          });
        }
      }

      if (
        person.birth_year !== undefined &&
        person.death_year !== undefined &&
        person.death_year <= person.birth_year
      ) {
        results.push({
          level: 2,
          type: "error",
          message: `死亡年份早于或等于出生年份: ${person.name}`,
          path: person.id,
        });
      }

      // 5. Gender validation (belt-and-suspenders after Zod)
      if (person.gender !== undefined && !["male", "female"].includes(person.gender)) {
        results.push({
          level: 2,
          type: "error",
          message: `性别值无效: ${person.gender} (应为 male 或 female)`,
          path: person.id,
        });
      }

      // 6. Birth / death month & day logic
      if (person.birth_month !== undefined && (person.birth_month < 1 || person.birth_month > 12)) {
        results.push({
          level: 2,
          type: "error",
          message: `出生月份无效: ${person.name} (${person.birth_month})`,
          path: person.id,
        });
      }
      if (person.birth_day !== undefined && (person.birth_day < 1 || person.birth_day > 31)) {
        results.push({
          level: 2,
          type: "error",
          message: `出生日期无效: ${person.name} (${person.birth_day})`,
          path: person.id,
        });
      }
      if (person.death_month !== undefined && (person.death_month < 1 || person.death_month > 12)) {
        results.push({
          level: 2,
          type: "error",
          message: `去世月份无效: ${person.name} (${person.death_month})`,
          path: person.id,
        });
      }
      if (person.death_day !== undefined && (person.death_day < 1 || person.death_day > 31)) {
        results.push({
          level: 2,
          type: "error",
          message: `去世日期无效: ${person.name} (${person.death_day})`,
          path: person.id,
        });
      }
    }

    return results;
  }

  // ── L3: Relationship Consistency ──────────────────────────────────────

  private validateLevel3(): ValidationResult[] {
    const results: ValidationResult[] = [];

    // Cross-reference validation
    results.push(...this.validateCrossReferences());

    // Orphaned records
    results.push(...this.checkOrphanedRecords());

    // 婚配单元模型（仅当项目已迁移到 unions/child_links 时运行）
    results.push(...this.validateUnionModel());

    return results;
  }

  // ── 婚配单元模型的语义校验 ────────────────────────────────────────────

  /**
   * 校验婚配单元与子女挂靠的约束（红/黄两级）。
   *
   * - 红：引用不存在、单元同人、跨世代挂靠、一个孩子两条 biological、
   *       非根缺父且未登记 gaps: parent、gaps 与实际矛盾、外族单元带子女。
   * - 黄：已登记 gaps 的缺失（老世代常态）。
   */
  validateUnionModel(): ValidationResult[] {
    const { allPersons, allUnions, allChildLinks } = flattenData(this.data);
    const results: ValidationResult[] = [];
    if (allUnions.length === 0 && allChildLinks.length === 0) return results;

    const err = (message: string, path?: string): ValidationResult => ({ level: 3, type: "error", message, path });
    const warn = (message: string, path?: string): ValidationResult => ({ level: 3, type: "warning", message, path });

    const personById = new Map(allPersons.map((p) => [p.id, p]));
    const genByPerson = new Map<string, number>();
    for (const gen of this.data.generations) for (const p of gen.persons) genByPerson.set(p.id, gen.number);

    // 1. 单元 ID 唯一 + 引用存在 + 两方不同人
    const seenUnion = new Set<string>();
    for (const u of allUnions) {
      if (seenUnion.has(u.id)) results.push(err(`婚配单元 ID 重复: ${u.id}`, u.id));
      seenUnion.add(u.id);
      for (const side of [u.husband, u.wife]) {
        if (side && !personById.has(side)) results.push(err(`婚配单元 ${u.id} 引用的人物不存在: ${side}`, u.id));
        if (side && genByPerson.get(side) !== u.generation) {
          results.push(err(`婚配单元 ${u.id} 的一方不在本世代（第${u.generation}世）: ${side}`, u.id));
        }
      }
    }

    // 2. order 在同一人身上不重复
    const ordersByPerson = new Map<string, Set<number>>();
    for (const u of allUnions) {
      for (const side of [u.husband, u.wife]) {
        if (!side || !u.order) continue;
        const set = ordersByPerson.get(side) ?? new Set<number>();
        if (set.has(u.order)) results.push(err(`同一人 ${side} 有两个婚配单元 order=${u.order}`, u.id));
        set.add(u.order);
        ordersByPerson.set(side, set);
      }
    }

    // 3. 同一对配偶不得重复建单元
    const pairs = new Set<string>();
    for (const u of allUnions) {
      if (!u.husband || !u.wife) continue;
      const key = [u.husband, u.wife].sort().join("|");
      if (pairs.has(key)) results.push(err(`同一对配偶重复建单元: ${u.id}`, u.id));
      pairs.add(key);
    }

    // 4. 子女挂靠：引用存在、世代 = 单元世代 + 1、一个孩子至多一条 biological
    const unionById = new Map(allUnions.map((u) => [u.id, u]));
    const bioByChild = new Map<string, number>();
    const childIds = new Set<string>();
    for (const link of allChildLinks) {
      const union = unionById.get(link.union);
      if (!union) {
        results.push(err(`子女挂靠指向不存在的单元: ${link.union}`, link.child));
        continue;
      }
      const childGen = genByPerson.get(link.child);
      if (childGen === undefined) {
        results.push(err(`子女挂靠指向不存在的人物: ${link.child}`, link.child));
        continue;
      }
      if (childGen !== union.generation + 1) {
        results.push(err(`子女 ${link.child} 的世代应为第${union.generation + 1}世，实际第${childGen}世`, link.child));
      }
      if (link.kind === "biological") bioByChild.set(link.child, (bioByChild.get(link.child) ?? 0) + 1);
      childIds.add(link.child);
    }
    for (const [child, count] of bioByChild) {
      if (count > 1) results.push(err(`子女 ${child} 有 ${count} 条 biological 挂靠，至多 1 条`, child));
    }

    // 5. 外族单元不得带子女（外族后代不入谱）
    for (const link of allChildLinks) {
      const union = unionById.get(link.union);
      if (union && (union.external_husband || union.external_wife)) {
        results.push(err(`外族单元 ${union.id} 不应有子女挂靠`, link.union));
      }
    }

    // 6. 父链：本族成员（男丁 + 记名女儿）必须可推出父；娶入配氏除外
    //    娶入 = 在 marriage/concubinage/unknown 单元里当 wife（或入赘当 husband）的人。
    const marriedIn = new Set<string>();
    for (const u of allUnions) {
      const kind = u.kind ?? "marriage";
      if (kind === "married_out") {
        if (u.husband) marriedIn.add(u.husband); // 入赘
      } else {
        if (u.wife) marriedIn.add(u.wife);
      }
    }
    for (const gen of this.data.generations) {
      if (gen.number === 1) continue;
      for (const person of gen.persons) {
        if (marriedIn.has(person.id)) continue;
        if (person.status?.includes("external")) continue;
        const hasParentLink = childIds.has(person.id);
        const declared = person.gaps?.includes("parent") ?? false;
        if (!hasParentLink && !declared) {
          results.push(err(`第${gen.number}世 ${person.name} 缺少父节点，且未登记 gaps: parent`, person.id));
        } else if (!hasParentLink && declared) {
          results.push(warn(`第${gen.number}世 ${person.name} 无父（已登记为缺失）`, person.id));
        } else if (hasParentLink && declared) {
          results.push(err(`第${gen.number}世 ${person.name} 有父却登记了 gaps: parent`, person.id));
        }
      }
    }

    // 7. gaps 与实际数据不得矛盾
    const inUnion = new Set<string>();
    for (const u of allUnions) {
      if (u.husband) inUnion.add(u.husband);
      if (u.wife) inUnion.add(u.wife);
    }
    const hasDates = (p: Person) =>
      p.birth_text !== undefined || p.birth_year !== undefined || p.death_text !== undefined || p.death_year !== undefined;
    for (const person of allPersons) {
      const gaps = person.gaps ?? [];
      if (gaps.includes("dates") && hasDates(person)) {
        results.push(err(`${person.name} 登记了 gaps: dates，但已有生卒数据`, person.id));
      }
      if (gaps.includes("spouse") && inUnion.has(person.id)) {
        results.push(err(`${person.name} 登记了 gaps: spouse，但已有婚配单元`, person.id));
      }
      if (gaps.includes("children")) {
        const unionsOfPerson = allUnions.filter((u) => u.husband === person.id || u.wife === person.id);
        if (unionsOfPerson.some((u) => allChildLinks.some((l) => l.union === u.id))) {
          results.push(err(`${person.name} 登记了 gaps: children，但已有子女挂靠`, person.id));
        }
      }
    }

    return results;
  }
}
