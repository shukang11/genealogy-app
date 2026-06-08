/**
 * 关系推导引擎
 * 自动从父子关系推导兄弟姐妹关系，处理出嗣等特殊关系逻辑。
 *
 * Ported from genealogy/core/relationship_resolver.py
 */

import type { Person, Relationship } from "./models";
import type { ProjectData, AdoptionRecord, ResolveResult } from "./types";

/**
 * Structural input accepted by the resolver.
 *
 * Both parser.ProjectData (Generation[]) and types.ProjectData (GenerationData[])
 * satisfy this — the resolver only needs `persons` and `relationships` from each
 * generation.
 */
interface ResolverInput {
  generations: Array<{
    persons: Person[];
    relationships: Relationship[];
  }>;
}

/**
 * RelationshipResolver — validates, processes adoptions, and infers sibling
 * relationships from project data.
 */
export class RelationshipResolver {
  private persons: Person[] = [];
  private relationships: Relationship[] = [];

  constructor(projectData?: ResolverInput) {
    if (projectData) {
      this.persons = projectData.generations.flatMap((g) => g.persons);
      this.relationships = projectData.generations.flatMap(
        (g) => g.relationships,
      );
    }
  }

  // ──────────────────────────────────────────────────
  //  Main entry point
  // ──────────────────────────────────────────────────

  /**
   * Resolve and infer all relationships.
   *
   * Steps:
   * 1. Validate relationship references (IDs exist)
   * 2. Process adoption_out: biological → adoptive parent transfer
   * 3. Infer siblings from shared parents
   *
   * Returns enriched relationship list with inferred entries appended.
   */
  resolveAllRelationships(projectData?: ResolverInput): ResolveResult {
    if (projectData) {
      this.persons = projectData.generations.flatMap((g) => g.persons);
      this.relationships = projectData.generations.flatMap(
        (g) => g.relationships,
      );
    }

    const allWarnings: string[] = [];

    // Step 1 — validate references
    const personIds = new Set(this.persons.map((p) => p.id));
    const validationErrors = this.validateRelationshipRefs(
      this.relationships,
      personIds,
    );
    allWarnings.push(...validationErrors);

    // Step 2 — process adoption_out relationships
    const { relationships: processedRels, adoptions } = this.processAdoptionOuts(
      this.relationships,
    );
    this.relationships = processedRels;

    // Step 3 — infer sibling relationships
    const enriched = this.inferSiblingRelationships(
      this.persons,
      this.relationships,
      adoptions,
    );
    this.relationships = enriched;

    return { relationships: this.relationships, warnings: allWarnings };
  }

  // ──────────────────────────────────────────────────
  //  Validation
  // ──────────────────────────────────────────────────

  /**
   * Validate that all person IDs referenced in relationships exist.
   * Returns an array of warning/error messages (empty = all valid).
   */
  validateRelationshipRefs(
    relationships: Relationship[],
    allPersonIds: Set<string>,
  ): string[] {
    const errors: string[] = [];

    for (const rel of relationships) {
      const idsToCheck: string[] = [];

      if (rel.type === "parent_child") {
        idsToCheck.push(rel.parent);
        if (rel.child) idsToCheck.push(rel.child);
      } else if (rel.type === "spouse") {
        idsToCheck.push(rel.person1, rel.person2);
      } else if (rel.type === "adoption") {
        idsToCheck.push(rel.parent);
        if (rel.child) idsToCheck.push(rel.child);
      } else if (rel.type === "adoption_out") {
        idsToCheck.push(rel.biological_parent, rel.adoptive_parent);
        if (rel.adoptive_child) idsToCheck.push(rel.adoptive_child);
      } else if (rel.type === "sibling") {
        idsToCheck.push(rel.person1, rel.person2);
      }

      for (const id of idsToCheck) {
        if (!allPersonIds.has(id)) {
          errors.push(
            `Relationship references non-existent person ID: ${id} (type: ${rel.type})`,
          );
        }
      }
    }

    return errors;
  }

  // ──────────────────────────────────────────────────
  //  Adoption handling
  // ──────────────────────────────────────────────────

  /**
   * Process adoption_out relationships.
   *
   * For each adoption_out:
   * - Records the biological_parent → adoptive_parent transfer of the child
   * - Adds a new parent_child link for the adoptive parent
   *
   * Returns updated relationships and adoption records used for sibling
   * filtering.
   */
  processAdoptionOuts(relationships: Relationship[]): {
    relationships: Relationship[];
    adoptions: AdoptionRecord[];
  } {
    const adoptions: AdoptionRecord[] = [];
    const result: Relationship[] = [...relationships];

    for (const rel of relationships) {
      if (rel.type !== "adoption_out") continue;

      const record: AdoptionRecord = {
        biologicalParent: rel.biological_parent,
        adoptiveParent: rel.adoptive_parent,
        adoptiveChild: rel.adoptive_child ?? "",
      };
      adoptions.push(record);

      // Tag the original biological parent-child link
      for (let i = 0; i < result.length; i++) {
        const r = result[i];
        if (
          r.type === "parent_child" &&
          r.parent === rel.biological_parent &&
          r.child === rel.adoptive_child
        ) {
          result[i] = {
            ...r,
            notes: r.notes
              ? `${r.notes}; [出嗣: 生父关系]`
              : "[出嗣: 生父关系]",
          };
        }
      }

      // Add adoptive parent-child link so the child appears under adoptive
      // parent's family tree
      if (rel.adoptive_child) {
        result.push({
          type: "parent_child" as const,
          parent: rel.adoptive_parent,
          child: rel.adoptive_child,
          notes: `出嗣: 养父子关系 (原父: ${rel.biological_parent})`,
        });
      }
    }

    return { relationships: result, adoptions };
  }

  // ──────────────────────────────────────────────────
  //  Sibling inference
  // ──────────────────────────────────────────────────

  /**
   * Infer sibling relationships from parent-child data.
   *
   * Algorithm:
   * 1. Group children by parent (from parent_child relationships)
   * 2. For each group, pair up children who share that parent
   * 3. Skip pairs that already have an explicit sibling relationship
   * 4. Skip pairs where one child is adopted and the other is biological
   *    (adopted child should NOT appear as sibling of biological children)
   * 5. Add inferred sibling relationships with a note about the common parent
   *
   * @param persons  - all persons (for ID validation)
   * @param relationships - current relationship list (after adoption processing)
   * @param adoptions - adoption records from processAdoptionOuts
   * @returns relationships with inferred sibling entries appended
   */
  inferSiblingRelationships(
    _persons: Person[],
    relationships: Relationship[],
    adoptions: AdoptionRecord[],
  ): Relationship[] {
    // Build map of adoptive children per parent
    const adoptiveChildrenOf = new Map<string, Set<string>>();
    for (const ad of adoptions) {
      if (!adoptiveChildrenOf.has(ad.adoptiveParent)) {
        adoptiveChildrenOf.set(ad.adoptiveParent, new Set());
      }
      adoptiveChildrenOf.get(ad.adoptiveParent)!.add(ad.adoptiveChild);
    }

    // Build parent → children map from parent_child relationships
    const parentChildrenMap = new Map<string, Set<string>>();
    for (const rel of relationships) {
      if (rel.type === "parent_child" && rel.child) {
        const parentId = rel.parent;
        const childId = rel.child;
        if (!parentChildrenMap.has(parentId)) {
          parentChildrenMap.set(parentId, new Set());
        }
        parentChildrenMap.get(parentId)!.add(childId);
      }
    }

    // Collect existing explicit sibling pairs to avoid duplicates
    const existingSiblings = new Set<string>();
    for (const rel of relationships) {
      if (rel.type === "sibling") {
        const key = [rel.person1, rel.person2].sort().join("|");
        existingSiblings.add(key);
      }
    }

    const result = [...relationships];

    // For each parent, infer siblings among children who share that parent
    for (const [parentId, children] of parentChildrenMap) {
      if (children.size <= 1) continue;

      const childArray = [...children];
      const adoptiveSet = adoptiveChildrenOf.get(parentId) ?? new Set<string>();

      for (let i = 0; i < childArray.length; i++) {
        for (let j = i + 1; j < childArray.length; j++) {
          const child1 = childArray[i];
          const child2 = childArray[j];

          // Skip if explicit sibling relationship already exists
          const key = [child1, child2].sort().join("|");
          if (existingSiblings.has(key)) continue;

          // Determine adoption status relative to this parent
          const c1Adopted = adoptiveSet.has(child1);
          const c2Adopted = adoptiveSet.has(child2);

          // Adopted child should NOT appear as sibling of biological children
          // in the adopting family
          if (c1Adopted !== c2Adopted) continue;

          // Record to prevent duplicates
          existingSiblings.add(key);

          // Determine note text
          const commonParentNote = c1Adopted ? "养" : "";

          result.push({
            type: "sibling" as const,
            person1: child1,
            person2: child2,
            notes: `推断兄弟关系 (共同${commonParentNote}父: ${parentId})`,
          });
        }
      }
    }

    return result;
  }

  // ──────────────────────────────────────────────────
  //  Query helpers
  // ──────────────────────────────────────────────────

  /**
   * Get all relationships involving a specific person.
   */
  getRelationshipsForPerson(personId: string): Relationship[] {
    return this.relationships.filter((rel) => {
      switch (rel.type) {
        case "parent_child":
          return rel.parent === personId || rel.child === personId;
        case "spouse":
          return rel.person1 === personId || rel.person2 === personId;
        case "adoption":
          return rel.parent === personId || rel.child === personId;
        case "adoption_out":
          return (
            rel.biological_parent === personId ||
            rel.adoptive_parent === personId ||
            rel.adoptive_child === personId
          );
        case "sibling":
          return rel.person1 === personId || rel.person2 === personId;
        default:
          return false;
      }
    });
  }

  /**
   * Get specific type of relatives for a person.
   *
   * @param personId - the person to query
   * @param type - "parents" | "children" | "spouses" | "siblings"
   * @returns array of related person IDs
   */
  getRelatives(
    personId: string,
    type: "parents" | "children" | "spouses" | "siblings",
  ): string[] {
    const result = new Set<string>();

    for (const rel of this.relationships) {
      switch (type) {
        case "parents":
          if (rel.type === "parent_child" && rel.child === personId) {
            result.add(rel.parent);
          }
          break;

        case "children":
          if (
            rel.type === "parent_child" &&
            rel.parent === personId &&
            rel.child
          ) {
            result.add(rel.child);
          }
          if (
            rel.type === "adoption" &&
            rel.parent === personId &&
            rel.child
          ) {
            result.add(rel.child);
          }
          break;

        case "spouses":
          if (rel.type === "spouse") {
            if (rel.person1 === personId) result.add(rel.person2);
            if (rel.person2 === personId) result.add(rel.person1);
          }
          break;

        case "siblings":
          if (rel.type === "sibling") {
            if (rel.person1 === personId) result.add(rel.person2);
            if (rel.person2 === personId) result.add(rel.person1);
          }
          break;
      }
    }

    return [...result];
  }
}
