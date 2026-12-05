/**
 * 婚配单元 → 派生的关系视图。
 *
 * 渲染层（世系图 / 人物页 / PDF）现在消费的是「人—人关系」，而新模型存的是
 * 「婚配单元 + 子女挂靠」。这一层负责把单元形状翻译成渲染需要的边，
 * **不写回数据**：单元仍是唯一事实源，派生值每次生成时重新计算。
 *
 * 规则：
 * - `spouse`：单元的两方都在册且都不是外族一方。
 * - `parent_child`：每个孩子**只出一条**（生父优先，无生父时用第一条继养）——
 *   这是世系图的落位依据，兼祧不能让孩子在树上重复出现。
 * - `adoption_out`：同一孩子既有 biological 又有 adoptive 挂靠时生成，
 *   三方齐（生父、嗣父、孩子），兼祧即多条 adoptive。仅靠继养挂靠的孩子另行告警。
 */
import type { GenerationData } from "./types";
import type { Relationship } from "./models";

export interface DerivedRelationships {
  relationships: Relationship[];
  warnings: string[];
}

/** 单元里代表「本族一方」的人：优先男方，否则女方。 */
function clanSide(husband: string | undefined, wife: string | undefined): string | undefined {
  return husband ?? wife;
}

export function deriveRelationships(generations: GenerationData[]): DerivedRelationships {
  const relationships: Relationship[] = [];
  const warnings: string[] = [];

  const genOfPerson = new Map<string, number>();
  for (const gen of generations) {
    for (const p of gen.persons) genOfPerson.set(p.id, gen.number);
  }

  const unions = generations.flatMap((g) =>
    (g.unions ?? []).map((u) => ({ union: u, generation: g.number })),
  );
  const unionById = new Map(unions.map((x) => [x.union.id, x]));

  // 配偶
  for (const { union } of unions) {
    if (union.husband && union.wife) {
      relationships.push({ type: "spouse", person1: union.husband, person2: union.wife });
    }
  }

  // 子女挂靠
  const biologicalParents = new Map<string, string[]>();
  const adoptiveParents = new Map<string, string[]>();
  const allParents = new Map<string, string[]>();

  for (const gen of generations) {
    for (const link of gen.childLinks ?? []) {
      const entry = unionById.get(link.union);
      if (!entry) {
        warnings.push(`子女挂靠指向不存在的单元: ${link.union}`);
        continue;
      }
      const parent = clanSide(entry.union.husband, entry.union.wife);
      if (!parent) {
        warnings.push(`单元 ${link.union} 没有本族一方，无法为 ${link.child} 推出父母`);
        continue;
      }

      const all = allParents.get(link.child) ?? [];
      all.push(parent);
      allParents.set(link.child, all);

      if (link.kind === "biological") {
        const list = biologicalParents.get(link.child) ?? [];
        list.push(parent);
        biologicalParents.set(link.child, list);
      } else if (link.kind === "adoptive") {
        const list = adoptiveParents.get(link.child) ?? [];
        list.push(parent);
        adoptiveParents.set(link.child, list);
      }
    }
  }

  // 落位边：每个孩子一条（生父优先）
  for (const [child, parents] of allParents) {
    const placement = biologicalParents.get(child)?.[0] ?? parents[0];
    if (placement) relationships.push({ type: "parent_child", parent: placement, child });
  }

  // 出嗣 / 兼祧：生父 + 嗣父 + 孩子
  for (const [child, adoptives] of adoptiveParents) {
    const biologicals = biologicalParents.get(child) ?? [];
    if (biologicals.length === 0) {
      warnings.push(`子女 ${child} 只有继养挂靠，没有生父母挂靠，无法生成出嗣关系`);
      continue;
    }
    for (const adoptive of adoptives) {
      relationships.push({
        type: "adoption_out",
        biological_parent: biologicals[0],
        adoptive_parent: adoptive,
        adoptive_child: child,
      });
    }
  }

  return { relationships, warnings };
}
