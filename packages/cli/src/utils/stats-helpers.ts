/**
 * stats command — pure logic extracted from stats.tsx
 *
 * Transforms raw ProjectData into the display-oriented StatsData.
 */

export interface StatsData {
  projectName: string;
  description: string;
  generationCount: number;
  personCount: number;
  relationshipCount: number;
  generations: Array<{
    num: number;
    name: string;
    personCount: number;
  }>;
}

/**
 * Transform raw project metadata into display-oriented StatsData.
 */
export function computeStatsData(params: {
  meta: { name: string; description: string };
  generationCount: number;
  personCount: number;
  relationshipCount: number;
  generations: Array<{ generationNumber: number; generationName: string; persons: unknown[] }>;
}): StatsData {
  return {
    projectName: params.meta.name || "未命名",
    description: params.meta.description || "",
    generationCount: params.generationCount,
    personCount: params.personCount,
    relationshipCount: params.relationshipCount,
    generations: params.generations.map((gen) => ({
      num: gen.generationNumber,
      name: gen.generationName,
      personCount: gen.persons.length,
    })),
  };
}
