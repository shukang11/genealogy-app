/**
 * 一个人的亲属视图（父母 / 配偶 / 子女 / 兄弟姐妹），标签直接给页面用。
 *
 * 这是「人物页要有哪些关系、各挂什么标签」的唯一实现处：从四张表（`m`/`c`/`a`）派生，
 * 页面不再自己拼单元。父母双方都出（`m` 一行里的丈夫与配氏），出嗣另记嗣父/嗣母，
 * 兼祧（同一人两条以上 `a` 条目）加「·兼祧」。
 */
import type { Family } from "./family";

export type ParentLabel = "父" | "母" | "嗣父" | "嗣母" | "嗣父·兼祧" | "嗣母·兼祧";

export type PersonRelations = {
  parents: Array<{ id: string; label: ParentLabel }>;
  spouses: string[];
  children: Array<{ id: string; adopted: boolean }>;
  siblings: string[];
};

export function relationsOfPerson(family: Family, personId: string): PersonRelations {
  const sexOf = new Map<string, "m" | "f">();
  for (const gen of family.g) for (const p of gen.p) sexOf.set(p.id, p.sex);
  const isMale = (id: string) => sexOf.get(id) === "m";

  // 本人挂靠在哪个单元的子女里
  const biologicalParents: string[] = [];
  const adoptiveParents: string[] = [];
  for (const gen of family.g) {
    for (const [parent, kids] of Object.entries(gen.c ?? {})) {
      if (kids.includes(personId)) biologicalParents.push(parent);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      if (kids.includes(personId)) adoptiveParents.push(adopter);
    }
  }

  const spouseOf = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      const [husband, ...wives] = row;
      if (!husband) continue;
      for (const wife of wives) {
        (spouseOf.get(husband) ?? spouseOf.set(husband, []).get(husband)!).push(wife);
        (spouseOf.get(wife) ?? spouseOf.set(wife, []).get(wife)!).push(husband);
      }
    }
  }

  // 父母：生身 + 嗣（嗣方与生方都列，页面按标签区分）
  const parents: PersonRelations["parents"] = [];
  const biologicalMother = biologicalParents.find((id) => !isMale(id));
  const biologicalFather = biologicalParents.find((id) => isMale(id));
  if (biologicalFather) parents.push({ id: biologicalFather, label: "父" });
  if (biologicalMother) parents.push({ id: biologicalMother, label: "母" });
  // 生父可能没列，但生父的配氏（在 `m` 里）就是母
  if (!biologicalMother && biologicalFather) {
    for (const wife of spouseOf.get(biologicalFather) ?? []) {
      if (!isMale(wife) && !parents.some((p) => p.id === wife)) parents.push({ id: wife, label: "母" });
    }
  }
  const multipleAdoptive = adoptiveParents.length > 1;
  for (const adopter of adoptiveParents) {
    const base = isMale(adopter) ? "嗣父" : "嗣母";
    const label = multipleAdoptive ? (`${base}·兼祧` as ParentLabel) : (base as ParentLabel);
    if (!parents.some((p) => p.id === adopter)) parents.push({ id: adopter, label });
  }

  // 子女：本人作为父/嗣父挂在下一代的条目
  const children: PersonRelations["children"] = [];
  for (const gen of family.g) {
    for (const [parent, kids] of Object.entries(gen.c ?? {})) {
      if (parent !== personId) continue;
      for (const kid of kids) children.push({ id: kid, adopted: false });
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      if (adopter !== personId) continue;
      for (const kid of kids) children.push({ id: kid, adopted: true });
    }
  }

  // 兄弟姐妹：与本人同一生父的其他孩子
  const siblings = new Set<string>();
  for (const father of biologicalParents) {
    for (const gen of family.g) {
      for (const [parent, kids] of Object.entries(gen.c ?? {})) {
        if (parent !== father) continue;
        for (const kid of kids) if (kid !== personId) siblings.add(kid);
      }
    }
  }

  return { parents, spouses: spouseOf.get(personId) ?? [], children, siblings: [...siblings] };
}