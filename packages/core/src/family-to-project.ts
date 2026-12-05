/**
 * 单文件模型 → `ProjectData`（旧内存形状）。
 *
 * 切换期适配器：CLI 与维护台目前都从 `ProjectData`（按世代、persons/unions/childLinks）
 * 取数，这里把 `family.toml` 适配过去，让整条链路一次切换、模板与页面都不用改。
 *
 * 适配是**有损的**：新格式没有的字段（`gaps`/`status`/`uncertain`/`sort_order`）不补，
 * 单元 id 是合成的（`u-{世}-{序号}`），只用于同一次运行内的引用。
 *
 * 等价测试 `family-project-adapter.test.ts` 钉住两件事：
 * 1. 适配后再走 `Generator.prepareTemplateData`，与直接 `templateDataFromFamily` 一致；
 * 2. 适配后的数据过旧 `Validator`，与 `validateFamily` 报同一批问题。
 *
 * 等页面与 CLI 直接吃 `Family`（S3），本文件删除。
 */
import type { ChildLink, Person, Relationship, Union, ProjectData, GenerationData } from "./types";
import type { Family } from "./family";
import { relationshipsOf } from "./family-to-template";

/** 单文件模型 → 旧内存形状。 */
export function familyToProjectData(family: Family, projectPath: string): ProjectData {
  const relationships = relationshipsOf(family);
  const genOf = new Map<string, number>();
  for (const gen of family.g) for (const p of gen.p) genOf.set(p.id, gen.n);

  /** 关系挂在「上一代」那一代：与旧解析「关系写到父辈文件」一致。 */
  const anchorOf = (rel: Relationship): string | undefined => {
    switch (rel.type) {
      case "parent_child":
      case "adoption":
        return rel.parent;
      case "spouse":
      case "sibling":
        return rel.person1;
      case "adoption_out":
        return rel.biological_parent;
    }
  };
  const relationsByGen = new Map<number, Relationship[]>();
  for (const rel of relationships) {
    const anchor = anchorOf(rel);
    const n = anchor !== undefined ? genOf.get(anchor) : undefined;
    if (n === undefined) continue;
    const list = relationsByGen.get(n) ?? [];
    list.push(rel);
    relationsByGen.set(n, list);
  }

  const generations: GenerationData[] = [];

  for (const gen of family.g) {
    const persons: Person[] = gen.p.map((p) => {
      const legacy: Record<string, unknown> = {
        id: p.id,
        name: p.name,
        gender: p.sex === "f" ? "female" : "male",
        photos: p.photo !== undefined ? [p.photo] : [],
      };
      if (p.rank !== undefined) legacy.birth_order_text = p.rank;
      if (p.zi !== undefined) legacy.courtesy_name = p.zi;
      if (p.note !== undefined) legacy.story = p.note;
      if (p.born !== undefined) legacy.birth_text = p.born;
      if (p.died !== undefined) legacy.death_text = p.died;
      const marriedTo = gen.o?.[p.id];
      if (marriedTo !== undefined) legacy.married_to = marriedTo;
      return legacy as unknown as Person;
    });

    // 婚配单元：一行一户 → 每个配氏一个单元
    const unions: Union[] = [];
    (gen.m ?? []).forEach((row, rowIndex) => {
      const [husband, ...wives] = row;
      if (!husband) return;
      if (wives.length === 0) {
        unions.push({ id: `u-${gen.n}-${rowIndex + 1}`, husband, order: 1, kind: "marriage" });
        return;
      }
      wives.forEach((wife, i) => {
        unions.push({ id: `u-${gen.n}-${rowIndex + 1}-${i + 1}`, husband, wife, order: i + 1, kind: "marriage" });
      });
    });
    for (const [daughter, husband] of Object.entries(gen.o ?? {})) {
      unions.push({ id: `u-${gen.n}-out-${unions.length + 1}`, wife: daughter, external_husband: husband, kind: "married_out" });
    }

    // 子女挂靠：一子一单元；出嗣一子一单元
    const childLinks: ChildLink[] = [];
    const unionOfPair = new Map<string, string>();
    for (const u of unions) if (u.husband && u.wife) unionOfPair.set(`${u.husband}|${u.wife}`, u.id);
    const soloUnionOf = new Map<string, string>();
    for (const u of unions) if (u.husband && !u.wife) soloUnionOf.set(u.husband, u.id);

    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      // 优先挂到「父亲 + 该孩子的生母」那一户；生母未录就挂到丈夫的单人户或首户
      const fatherUnions = unions.filter((u) => u.husband === father);
      const target = fatherUnions.length > 0 ? fatherUnions[0].id : soloUnionOf.get(father);
      for (const kid of kids) {
        if (!target) continue;
        childLinks.push({ union: target, child: kid, kind: "biological" });
      }
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      const adopterUnions = unions.filter((u) => u.husband === adopter || u.wife === adopter);
      const target = adopterUnions.length > 0 ? adopterUnions[0].id : soloUnionOf.get(adopter);
      for (const kid of kids) {
        if (!target) continue;
        childLinks.push({ union: target, child: kid, kind: "adoptive" });
      }
    }

    generations.push({
      number: gen.n,
      dirName: `gen${String(gen.n).padStart(2, "0")}`,
      generationName: gen.name ?? `第${gen.n}世`,
      character: gen.char,
      persons,
      relationships: relationsByGen.get(gen.n) ?? [],
      unions,
      childLinks,
    });
  }

  return {
    generations,
    projectPath,
    genealogyConfig: {
      project: {
        name: family.name,
        title: family.title,
        version: family.version,
      },
    },
  };
}
