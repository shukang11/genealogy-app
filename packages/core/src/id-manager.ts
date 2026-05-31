/**
 * ID Manager — handles person ID generation, parsing, registration, and validation.
 */

export interface ParsedId {
  generation: number;
  name: string;
  suffix: string;
  format: "old" | "new";
}

export interface IdInfo {
  generation: number;
  filePath: string;
  parsed: ParsedId;
}

export interface RegistryExport {
  totalIds: number;
  byGeneration: Record<string, string[]>;
  registry: Record<string, IdInfo>;
}

export class IDManager {
  private registry: Map<string, IdInfo> = new Map();
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
  }

  /**
   * Generate a person ID.
   * Old format: geneal_{generation}_{name}_{suffix}
   * New format: gen{generation}_{name}_{suffix}
   */
  static generateId(
    generation: number,
    name: string,
    suffix: string,
    format: "old" | "new",
  ): string {
    const cleanName = name.replace(/[^a-zA-Z\u4e00-\u9fff]/g, "");
    const genStr = generation.toString().padStart(2, "0");

    if (format === "old") {
      return `geneal_${genStr}_${cleanName}_${suffix}`;
    }
    // New format: pad suffix to 3 digits if it's numeric
    const paddedSuffix = /^\d+$/.test(suffix)
      ? suffix.padStart(3, "0")
      : suffix;
    return `gen${genStr}_${cleanName}_${paddedSuffix}`;
  }

  /**
   * Parse a person ID into its components.
   * Returns null if the ID format is invalid.
   */
  static parseId(id: string): ParsedId | null {
    if (!id) return null;

    // New format: gen{generation}_{name}_{suffix} (suffix must be numeric)
    const newMatch = id.match(/^gen(\d+)_([^_]+)_(\d+)$/);
    if (newMatch) {
      const generation = parseInt(newMatch[1], 10);
      const name = newMatch[2];
      const suffix = newMatch[3];
      if (!name || !suffix || name.length === 0 || suffix.length === 0)
        return null;
      return { generation, name, suffix, format: "new" };
    }

    // Old format: geneal_{generation}_{name}_{suffix}
    const oldMatch = id.match(/^geneal_(\d+)_(.+)_(.+)$/);
    if (oldMatch) {
      const generation = parseInt(oldMatch[1], 10);
      const name = oldMatch[2];
      const suffix = oldMatch[3];
      if (!name || !suffix || name.length === 0 || suffix.length === 0)
        return null;
      return { generation, name, suffix, format: "old" };
    }

    return null;
  }

  /**
   * Check if an ID is valid.
   */
  isValidId(id: string): boolean {
    const parsed = IDManager.parseId(id);
    if (!parsed) return false;
    return parsed.name.length > 0 && parsed.suffix.length > 0;
  }

  /**
   * Register an ID in the registry.
   * Returns true if registration succeeded, false if ID already exists.
   */
  registerId(
    id: string,
    generation: number,
    filePath: string,
  ): boolean {
    if (this.registry.has(id)) return false;

    const parsed = IDManager.parseId(id);
    if (!parsed) return false;

    this.registry.set(id, { generation, filePath, parsed });
    return true;
  }

  /**
   * Check if an ID exists in the registry.
   */
  checkIdExists(id: string): boolean {
    return this.registry.has(id);
  }

  /**
   * Get info about a registered ID.
   */
  getIdInfo(id: string): IdInfo | null {
    return this.registry.get(id) ?? null;
  }

  /**
   * Find all IDs belonging to a specific generation.
   */
  findIdsByGeneration(generation: number): string[] {
    const results: string[] = [];
    for (const [id, info] of this.registry) {
      if (info.generation === generation) {
        results.push(id);
      }
    }
    return results;
  }

  /**
   * Find all IDs with a specific name.
   */
  findIdsByName(name: string): string[] {
    const results: string[] = [];
    for (const [id, info] of this.registry) {
      if (info.parsed.name === name) {
        results.push(id);
      }
    }
    return results;
  }

  /**
   * Suggest a unique ID, appending a numeric suffix if the base ID is taken.
   */
  suggestUniqueId(
    generation: number,
    name: string,
    suffix: string,
  ): string {
    const baseId = IDManager.generateId(generation, name, suffix, "old");

    if (!this.registry.has(baseId)) {
      return baseId;
    }

    let counter = 1;
    while (this.registry.has(`${baseId}${counter}`)) {
      counter++;
    }
    return `${baseId}${counter}`;
  }

  /**
   * Validate cross-references in relationships.
   * Returns an array of error messages.
   */
  validateCrossReferences(
    relationships: Record<string, string>[],
  ): string[] {
    const errors: string[] = [];

    for (const rel of relationships) {
      if ("parent" in rel && "child" in rel) {
        if (!this.registry.has(rel.parent)) {
          errors.push(`引用的父亲ID不存在: ${rel.parent}`);
        }
        if (!this.registry.has(rel.child)) {
          errors.push(`引用的子女ID不存在: ${rel.child}`);
        }
      }
      if ("person1" in rel && "person2" in rel) {
        if (!this.registry.has(rel.person1)) {
          errors.push(`引用的人物ID不存在: ${rel.person1}`);
        }
        if (!this.registry.has(rel.person2)) {
          errors.push(`引用的人物ID不存在: ${rel.person2}`);
        }
      }
    }

    return errors;
  }

  /**
   * Export the entire registry.
   */
  exportRegistry(): RegistryExport {
    const byGeneration: Record<string, string[]> = {};
    const registry: Record<string, IdInfo> = {};

    for (const [id, info] of this.registry) {
      registry[id] = info;
      const genKey = info.generation.toString();
      if (!byGeneration[genKey]) {
        byGeneration[genKey] = [];
      }
      byGeneration[genKey].push(id);
    }

    return {
      totalIds: this.registry.size,
      byGeneration,
      registry,
    };
  }
}
