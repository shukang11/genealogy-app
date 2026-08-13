/**
 * 数据验证器 — L1 (Project Structure) → L2 (Data Integrity) → L3 (Relationship Consistency)
 *
 * Each level gates the next: L2 only runs if L1 has no errors, L3 only if L2 has none.
 * Results are ordered by severity: errors first, then warnings, then info.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Person, Relationship } from "./models";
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
} {
  const allPersons: Person[] = [];
  const allRelationships: Relationship[] = [];
  for (const gen of data.generations) {
    allPersons.push(...gen.persons);
    allRelationships.push(...gen.relationships);
  }
  return { allPersons, allRelationships };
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
      const fields: (string | undefined)[] = [];
      switch (rel.type) {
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

    return results;
  }
}
