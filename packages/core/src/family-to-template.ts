/**
 * `family.toml` 的模型 → 渲染上下文（`TemplateData`）。
 *
 * 这是切换数据源期间的**兼容层**：渲染模板还是吃老形状的人与关系边，
 * 这里把 `m`/`c`/`a`/`o` 翻成渲染需要的 `spouse`/`parent_child`/`adoption_out`，
 * 并把 `sex`→`gender`、`rank`→`birth_order_text`、`zi`→`courtesy_name` 等对回去。
 *
 * 它替掉原来的 `union-derive.ts`：那边是「单元 → 边」，这边是「单文件 → 边」，
 * 但都不写回数据，派生值每次生成时重算。
 *
 * 模板改成直接吃 `c`/`a`/`m` 之后，这一层就可以删。
 */
import type { GenerationGroup, Person, Relationship, TemplateData } from "./types";
import type { Family, Person as FamilyPerson } from "./family";

/** 生卒文本里能读出 4 位数字就当数字年份，供只认数字的既有页面用。 */
function yearOf(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const match = /\d{3,4}/.exec(text);
  return match ? Number(match[0]) : undefined;
}

/**
 * 把单文件模型的人翻成渲染层吃的形状。
 *
 * `birth_order` 取「在该父辈 `c` 里的位次」（右为长）；没有父的不写，
 * 与旧模型「谱上没有就不填」一致。
 */
export function personsOf(family: Family): Person[] {
  const orderInFather = new Map<string, number>();
  for (const gen of family.g) {
    for (const kids of Object.values(gen.c ?? {})) {
      kids.forEach((kid, i) => orderInFather.set(kid, i + 1));
    }
  }
  const marriedToOf = new Map<string, string>();
  for (const gen of family.g) {
    for (const [daughter, husband] of Object.entries(gen.o ?? {})) marriedToOf.set(daughter, husband);
  }

  const out: Person[] = [];
  for (const gen of family.g) {
    for (const p of gen.p as FamilyPerson[]) {
      const legacy: Record<string, unknown> = {
        id: p.id,
        name: p.name,
        generation: gen.n,
        gender: p.sex === "f" ? "female" : "male",
        photos: p.photo !== undefined ? [p.photo] : [],
      };
      if (p.rank !== undefined) legacy.birth_order_text = p.rank;
      if (p.zi !== undefined) legacy.courtesy_name = p.zi;
      if (p.note !== undefined) legacy.story = p.note;
      if (p.born !== undefined) {
        legacy.birth_text = p.born;
        const year = yearOf(p.born);
        if (year !== undefined) legacy.birth_year = year;
      }
      if (p.died !== undefined) {
        legacy.death_text = p.died;
        const year = yearOf(p.died);
        if (year !== undefined) legacy.death_year = year;
      }
      const order = orderInFather.get(p.id);
      if (order !== undefined) legacy.birth_order = order;
      const marriedTo = marriedToOf.get(p.id);
      if (marriedTo !== undefined) legacy.married_to = marriedTo;
      out.push(legacy as unknown as Person);
    }
  }
  return out;
}

/**
 * 单文件模型 → 渲染层吃的关系边。
 *
 * 语义对齐旧 `union-derive`：
 * - `spouse`：每户的丈夫与每一位配氏各一条
 * - `parent_child`：每个孩子**只出一条**（生父优先，无生父时用第一位嗣父）——
 *   世系图靠它落位，兼祧不能让孩子在树上重复出现
 * - `adoption_out`：同时有生父与嗣父的孩子，三方齐（兼祧 = 多条）
 *
 * 只有嗣父、没有生父的孩子不另出 `adoption` 边（旧链路也不出），
 * 它与「亲生」在树上看着一样；这是已知局限，等渲染模板直接读 `c`/`a` 时再区分。
 */
export function relationshipsOf(family: Family): Relationship[] {
  const relationships: Relationship[] = [];

  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      const [husband, ...wives] = row;
      if (!husband) continue;
      for (const wife of wives) {
        relationships.push({ type: "spouse", person1: husband, person2: wife });
      }
    }
  }

  const biologicalFather = new Map<string, string>();
  const adopters = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      for (const kid of kids) biologicalFather.set(kid, father);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) {
        const list = adopters.get(kid) ?? [];
        list.push(adopter);
        adopters.set(kid, list);
      }
    }
  }

  const placed = new Set<string>();
  for (const [kid, father] of biologicalFather) {
    relationships.push({ type: "parent_child", parent: father, child: kid });
    placed.add(kid);
  }
  for (const [kid, list] of adopters) {
    const biological = biologicalFather.get(kid);
    if (biological === undefined) {
      relationships.push({ type: "parent_child", parent: list[0], child: kid });
      placed.add(kid);
      continue;
    }
    for (const adopter of list) {
      relationships.push({
        type: "adoption_out",
        biological_parent: biological,
        adoptive_parent: adopter,
        adoptive_child: kid,
      });
    }
  }

  return relationships;
}

/** 单文件模型 → 模板上下文。纯函数：不读盘、不写盘。 */
export function templateDataFromFamily(
  family: Family,
  options: { title?: string; description?: string; version?: string } = {},
): TemplateData {
  const allPersons = personsOf(family);
  const allRelationships = relationshipsOf(family);
  const byId = new Map(allPersons.map((p) => [p.id, p]));

  const generations: GenerationGroup[] = family.g.map((gen) => ({
    number: gen.n,
    name: gen.name ?? `第${gen.n}世`,
    persons: gen.p.map((p) => byId.get(p.id)!),
  }));

  return {
    project: {
      name: family.name,
      title: options.title ?? family.title,
      description: options.description ?? "",
      version: options.version ?? family.version,
    },
    generations,
    allPersons,
    allRelationships,
    totalPersons: allPersons.length,
    totalGenerations: generations.length,
    totalRelationships: allRelationships.length,
  };
}
