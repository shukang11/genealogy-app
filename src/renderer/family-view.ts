/**
 * `Family` → 导出页消费的视图。
 *
 * 成品页上的 `window.familyData` 是 `assets/js/*.js` 的既定契约（字段名是旧的：
 * `gender`、`birth_order_text`、`courtesy_name`、`birth_year`…）。派生值每次生成时
 * 重算，不写回 `family.toml`。
 *
 * 关系边只出渲染需要的三种：`spouse`、每个孩子**一条** `parent_child`（生父优先，
 * 无生父时用首位嗣父，供卡片落位）、以及每位嗣父各一条 `adoption_out`（出嗣 / 过继）。
 * 生父与嗣父同时存在时，两条边都在：页面用 `adoption_out` 画虚线并按数据打「嗣」标记。
 */
import { indexFamily, type Family, type Person } from "../core";

/** 渲染层吃的人（字段名沿用导出页契约）。 */
export type ViewPerson = {
  id: string;
  name: string;
  generation: number;
  gender: "male" | "female";
  photos: string[];
  birth_order_text?: string;
  courtesy_name?: string;
  story?: string;
  birth_text?: string;
  birth_year?: number;
  death_text?: string;
  death_year?: number;
  birth_order?: number;
  married_to?: string;
};

/** 渲染层吃的关系边。 */
export type ViewRelationship =
  | { type: "parent_child"; parent: string; child: string }
  | { type: "spouse"; person1: string; person2: string }
  | { type: "adoption_out"; biological_parent?: string; adoptive_parent: string; adoptive_child: string };

/** 一世：编号、显示名、字派用字与成员。 */
export type ViewGeneration = { number: number; name: string; char?: string; persons: ViewPerson[] };

/** `window.familyData` 的完整形状。 */
export type FamilyView = {
  project: { name: string; title?: string; description: string; version?: string };
  generations: ViewGeneration[];
  allPersons: ViewPerson[];
  allRelationships: ViewRelationship[];
  totalPersons: number;
  totalGenerations: number;
  totalRelationships: number;
};

/** 生卒文本里有 3–4 位数字就当年份，喂给只认数字的既有页面。 */
export function yearOf(text: string | undefined): number | undefined {
  const match = text ? /\d{3,4}/.exec(text) : null;
  return match ? Number(match[0]) : undefined;
}

/** 单文件模型 → 页面视图。纯函数：不读盘、不写盘。 */
export function buildFamilyView(family: Family): FamilyView {
  const index = indexFamily(family);
  const marriedOut = new Map<string, string>();
  for (const gen of family.g) for (const [id, husband] of Object.entries(gen.o ?? {})) marriedOut.set(id, husband);

  const toViewPerson = (person: Person, generation: number): ViewPerson => {
    const view: ViewPerson = {
      id: person.id,
      name: person.name,
      generation,
      gender: person.sex === "f" ? "female" : "male",
      photos: person.photo !== undefined ? [person.photo] : [],
    };
    if (person.rank !== undefined) view.birth_order_text = person.rank;
    if (person.zi !== undefined) view.courtesy_name = person.zi;
    if (person.note !== undefined) view.story = person.note;
    if (person.born !== undefined) {
      view.birth_text = person.born;
      const year = yearOf(person.born);
      if (year !== undefined) view.birth_year = year;
    }
    if (person.died !== undefined) {
      view.death_text = person.died;
      const year = yearOf(person.died);
      if (year !== undefined) view.death_year = year;
    }
    const order = index.birthOrderOf.get(person.id);
    if (order !== undefined) view.birth_order = order;
    const husband = marriedOut.get(person.id);
    if (husband !== undefined) view.married_to = husband;
    return view;
  };

  const byId = new Map<string, ViewPerson>();
  for (const gen of family.g) for (const person of gen.p) byId.set(person.id, toViewPerson(person, gen.n));
  const allPersons = [...byId.values()];
  const allRelationships = buildRelationships(family, index);

  return {
    project: { name: family.name, title: family.title, description: "", version: family.version },
    generations: family.g.map((gen) => {
      const view: ViewGeneration = {
        number: gen.n,
        name: gen.name ?? `第${gen.n}世`,
        persons: gen.p.map((p) => byId.get(p.id)!),
      };
      if (gen.char !== undefined) view.char = gen.char;
      return view;
    }),
    allPersons,
    allRelationships,
    totalPersons: allPersons.length,
    totalGenerations: family.g.length,
    totalRelationships: allRelationships.length,
  };
}

/** 关系边（顺序固定：先婚配，再生父，最后出嗣）。 */
function buildRelationships(family: Family, index: ReturnType<typeof indexFamily>): ViewRelationship[] {
  const relationships: ViewRelationship[] = [];

  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      const [husband, ...wives] = row;
      if (!husband) continue;
      for (const wife of wives) relationships.push({ type: "spouse", person1: husband, person2: wife });
    }
  }

  // 每个孩子只出一条亲子边：生父优先，无生父用首位嗣父。这条边只负责落位。
  const placed = new Set<string>();
  for (const [kid, father] of index.fatherOf) {
    relationships.push({ type: "parent_child", parent: father, child: kid });
    placed.add(kid);
  }
  for (const [kid, adopters] of index.adoptersOf) {
    if (!placed.has(kid)) {
      relationships.push({ type: "parent_child", parent: adopters[0]!, child: kid });
      placed.add(kid);
    }
    // 每位嗣父一条出嗣边：生父存在时记录生父，无生父（纯过继）时省字段。
    const biological = index.fatherOf.get(kid);
    for (const adopter of adopters) {
      relationships.push({
        type: "adoption_out",
        ...(biological !== undefined ? { biological_parent: biological } : {}),
        adoptive_parent: adopter,
        adoptive_child: kid,
      });
    }
  }
  return relationships;
}
