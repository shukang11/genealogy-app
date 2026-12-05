/**
 * 旧落盘（世代目录 × persons.toml + unions/child_links）→ 单文件 `family.toml`。
 *
 * 这是过渡件：新格式与旧格式并存期间，用它把已有数据搬过去，并提供
 * `format-equivalence` 测试的对照基准。旧解析层删掉后，本文件随之删除。
 *
 * 无损原则：新格式没有对应字段的旧字段（`gaps`、`status`、`uncertain`、`given_name`、
 * `origin`、`residence`），能并入 `note` 的都并进去，并不了的丢在 `dropped` 里报出来，
 * 不静默消失。
 */
import type { ProjectData } from "./types";
import type { Family, Generation, Person } from "./family";

export type ConversionReport = {
  /** 旧模型计数，用于和转换后对账。 */
  before: { generations: number; people: number; unions: number; childLinks: number };
  /** 转换后计数。 */
  after: ReturnType<typeof countFamily>;
  /** 新格式没有对应字段、并入 note 的字段及出现次数。 */
  mergedIntoNote: Record<string, number>;
  /** 新格式承载不了、被丢弃的字段及出现次数。 */
  dropped: Record<string, number>;
  /** 既无本族一方也无外族丈夫的单元 / 挂靠，无法落位 */
  droppedLinks: number;
};

function countFamily(family: Family) {
  let households = 0;
  let wives = 0;
  let children = 0;
  let adopted = 0;
  let marriedOut = 0;
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      households++;
      wives += Math.max(0, row.length - 1);
    }
    for (const kids of Object.values(gen.c ?? {})) children += kids.length;
    for (const kids of Object.values(gen.a ?? {})) adopted += kids.length;
    marriedOut += Object.keys(gen.o ?? {}).length;
  }
  return {
    generations: family.g.length,
    people: family.g.reduce((n, g) => n + g.p.length, 0),
    households,
    wives,
    children,
    adopted,
    marriedOut,
  };
}

/** 把谱面生卒拼成一个文本：优先原文，其次数字。 */
function joinDate(text?: string, year?: number, month?: number, day?: number): string | undefined {
  if (text !== undefined && text.trim() !== "") return text;
  if (year === undefined) return undefined;
  const parts = [String(year)];
  if (month !== undefined) parts.push(String(month));
  if (day !== undefined) parts.push(String(day));
  return parts.join("-");
}

/**
 * 旧模型 → 单文件模型。
 *
 * 新 id：`{世代}-{旧 id 里的拼音}`（`gen13_baolan_001` → `13-baolan`），
 * 同一世拼音撞车时追加 `-2`、`-3`（四位「刘氏」）。
 */
export function toFamily(data: ProjectData, projectName: string): { family: Family; report: ConversionReport } {
  const config = data.genealogyConfig.project;
  const mergedIntoNote: Record<string, number> = {};
  const dropped: Record<string, number> = {};
  const bump = (bag: Record<string, number>, key: string) => {
    bag[key] = (bag[key] ?? 0) + 1;
  };

  const newId = new Map<string, string>();
  const birthOrderOf = new Map<string, number>();
  const taken = new Map<number, Set<string>>();

  const deriveId = (oldId: string, genNumber: number): string => {
    const match = /^gen\d{2}_([^_]+)(?:_\d+)?$/.exec(oldId);
    const slug = (match?.[1] ?? oldId.replace(/\W+/g, "_")).toLowerCase();
    const used = taken.get(genNumber) ?? new Set<string>();
    taken.set(genNumber, used);
    let id = `${genNumber}-${slug}`;
    let i = 2;
    while (used.has(id)) id = `${genNumber}-${slug}-${i++}`;
    used.add(id);
    return id;
  };

  for (const gen of data.generations) {
    for (const p of gen.persons) {
      newId.set(p.id, deriveId(p.id, gen.number));
      birthOrderOf.set(p.id, p.birth_order ?? 999);
      for (const key of ["gaps", "status", "uncertain"] as const) {
        if (p[key] !== undefined) bump(dropped, key);
      }
    }
  }
  const map = (id: string | undefined): string | undefined => (id ? newId.get(id) : undefined);

  let droppedLinks = 0;
  const generations: Generation[] = [];

  for (const gen of data.generations) {
    const persons: Person[] = gen.persons.map((p) => {
      const noteParts: string[] = [];
      if (p.story !== undefined && p.story.trim() !== "") noteParts.push(p.story.trim());
      const absorb = (label: string, value: string | undefined, key: string) => {
        if (value === undefined || value.trim() === "") return;
        bump(mergedIntoNote, key);
        noteParts.push(`${label}${value.trim()}`);
      };
      absorb("本名：", p.given_name, "given_name");
      absorb("出身：", p.origin, "origin");
      absorb("住：", p.residence, "residence");

      const person: Person = {
        id: newId.get(p.id)!,
        name: p.name,
        sex: p.gender === "female" ? "f" : "m",
      };
      if (p.birth_order_text !== undefined && p.birth_order_text.trim() !== "") person.rank = p.birth_order_text.trim();
      if (p.courtesy_name !== undefined) person.zi = p.courtesy_name;
      const born = joinDate(p.birth_text, p.birth_year, p.birth_month, p.birth_day);
      const died = joinDate(p.death_text, p.death_year, p.death_month, p.death_day);
      if (born !== undefined) person.born = born;
      if (died !== undefined) person.died = died;
      if (noteParts.length > 0) person.note = noteParts.join("；");
      if (p.photos !== undefined && p.photos.length > 0) {
        person.photo = p.photos[0];
        if (p.photos.length > 1) bump(dropped, "photos[1..]");
      }
      return person;
    });

    // 婚配：一个人只有一行。同一丈夫的多个单元（含「配氏未入册」）合并成一行，
    // 配氏按 order 排；只有单人户的丈夫保留单人行。
    const wivesByHusband = new Map<string, Array<{ id: string; order: number }>>();
    const soloHusband = new Set<string>();
    const o: Record<string, string> = {};
    for (const u of gen.unions ?? []) {
      if (u.husband && u.wife) {
        const list = wivesByHusband.get(u.husband) ?? [];
        list.push({ id: u.wife, order: u.order ?? 99 });
        wivesByHusband.set(u.husband, list);
      } else if (!u.husband && u.wife && u.external_husband) {
        o[map(u.wife)!] = u.external_husband;
      } else if (u.husband && !u.wife && !u.external_wife) {
        soloHusband.add(u.husband);
      } else {
        droppedLinks++;
      }
    }
    const m: string[][] = [];
    for (const [husband, wives] of wivesByHusband) {
      m.push([map(husband)!, ...wives.sort((a, b) => a.order - b.order).map((w) => map(w.id)!)]);
      soloHusband.delete(husband);
    }
    for (const husband of soloHusband) m.push([map(husband)!]);

    // 子女 / 出嗣
    const clanOf = (unionId: string): string | undefined => {
      const u = (gen.unions ?? []).find((x) => x.id === unionId);
      return u?.husband ?? u?.wife;
    };
    const bio = new Map<string, string[]>();
    const adoptive = new Map<string, string[]>();
    for (const link of gen.childLinks ?? []) {
      const parent = clanOf(link.union);
      if (!parent) {
        droppedLinks++;
        continue;
      }
      const bucket = link.kind === "adoptive" ? adoptive : bio;
      const list = bucket.get(parent) ?? [];
      list.push(link.child);
      bucket.set(parent, list);
    }
    // 排行序必须全项目查：子女在下一代的 persons 里
    const toRecord = (bucket: Map<string, string[]>): Record<string, string[]> => {
      const rec: Record<string, string[]> = {};
      for (const [parent, kids] of bucket) {
        rec[map(parent)!] = kids
          .sort((a, b) => (birthOrderOf.get(a) ?? 999) - (birthOrderOf.get(b) ?? 999) || a.localeCompare(b))
          .map((k) => map(k)!);
      }
      return rec;
    };
    const c = toRecord(bio);
    const a = toRecord(adoptive);

    generations.push({
      n: gen.number,
      name: gen.generationName,
      char: gen.character,
      p: persons,
      ...(m.length > 0 ? { m } : {}),
      ...(Object.keys(c).length > 0 ? { c } : {}),
      ...(Object.keys(a).length > 0 ? { a } : {}),
      ...(Object.keys(o).length > 0 ? { o } : {}),
    });
  }

  const family: Family = {
    name: projectName,
    title: config.title,
    version: config.version,
    template: data.genealogyConfig.output?.html?.template,
    g: generations,
  };

  return {
    family,
    report: {
      before: {
        generations: data.generations.length,
        people: data.generations.reduce((n, g) => n + g.persons.length, 0),
        unions: data.generations.reduce((n, g) => n + (g.unions?.length ?? 0), 0),
        childLinks: data.generations.reduce((n, g) => n + (g.childLinks?.length ?? 0), 0),
      },
      after: countFamily(family),
      mergedIntoNote,
      dropped,
      droppedLinks,
    },
  };
}
