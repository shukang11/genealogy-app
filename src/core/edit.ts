/**
 * 写操作层：全部是**纯函数**——输入 `Family` 与动作，返回新的 `Family`，不读盘不写盘。
 *
 * 入口只有「人」：加一个人（顺带挂父 / 配 / 嗣父 / 外嫁）、改一个人（字段、父、排行、
 * 配偶、嗣父、外嫁）、删一个人、查与详情。世代不是用户输入的主语：有父按父 + 1、
 * 有配按配同世，`gen` 只在断代时当锚点。
 */
import { indexFamily, type Family, type Generation, type Person, type Sex } from "./family";

export class FamilyEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FamilyEditError";
  }
}

/** 可展示字段。空字符串等于删字段。 */
export type PersonFields = {
  name?: string;
  sex?: Sex;
  rank?: string;
  zi?: string;
  born?: string;
  died?: string;
  note?: string;
  photo?: string;
  /** 外嫁去向（写进本世 `o` 表，不是 `Person` 字段）。 */
  marriedOut?: string;
};

export type AddOptions = PersonFields & {
  name: string;
  /** 父亲 id：自动取父世 + 1，并挂进父的 `c`。 */
  father?: string;
  /** 配偶 id：自动同世，并挂进婚配行 `m`（未指定 `sex` 时取配偶反向性别）。 */
  spouse?: string;
  /** 嗣父 id：挂 `a`；无父无配时按嗣父世 + 1 推世。 */
  adoptFather?: string;
  /** 世代锚点：只在没有父 / 配 / 嗣父时生效，缺省 1。 */
  gen?: number;
  /** 指定 id；缺省按 `{世代}-{slug}` 生成全项目唯一的 id。 */
  id?: string;
};

export type EditOptions = PersonFields & {
  /** 改父（`""` 清父）：重算世代、迁移归桶并更新 `c`。 */
  father?: string;
  /** 嗣父（`""` 清嗣父）。 */
  adoptFather?: string;
  /** 同辈调序，1 起：调整在生父 `c[父]` 里的位次。 */
  order?: number;
  /** 已存在的 id 直接挂 `m`；否则同世新建反向性别配偶再挂 `m`。 */
  addSpouse?: string;
  /** 解除与某人的婚配。 */
  removeSpouse?: string;
};

export type RemoveOptions = { force?: boolean };

export type SearchHit = { id: string; name: string; generation: number; rank?: string; zi?: string };

export type Kin = { id: string; name: string };

/** 一个人 + 它的直系关系。 */
export type PersonDetail = {
  person: Person;
  generation: number;
  birthOrder?: number;
  father?: Kin;
  spouses: Kin[];
  children: Kin[];
  adopters: Kin[];
  adoptedChildren: Kin[];
  marriedOut?: string;
};

const FIELDS = ["rank", "zi", "born", "died", "note", "photo"] as const;

const clone = (family: Family): Family => structuredClone(family);

const opposite = (sex: Sex): Sex => (sex === "m" ? "f" : "m");

/** 拼音化：只用于给新 id 造一个可读后缀。 */
export function slugify(name: string): string {
  if (/^[a-z0-9-]+$/i.test(name)) return name.toLowerCase();
  // 中文没有通行且无依赖的拼音表，退回「组字」式短码：取码点三十六进制，
  // 保持稳定、可搜索，且不与 `{世代}-{拼音}` 的人工 id 冲突。
  return [...name].map((ch) => ch.codePointAt(0)!.toString(36)).join("");
}

function usedIds(family: Family): Set<string> {
  const used = new Set<string>();
  for (const gen of family.g) for (const p of gen.p) used.add(p.id);
  return used;
}

/** 全项目唯一的 id：`{世代}-{slug}`，撞车追加 `-2`、`-3`。 */
export function nextPersonId(family: Family, genNumber: number, name: string): string {
  const used = usedIds(family);
  const base = `${genNumber}-${slugify(name)}`;
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** 定位一个人与它所属的世代。 */
function locate(family: Family, id: string): { gen: Generation; person: Person } {
  for (const gen of family.g) {
    const person = gen.p.find((p) => p.id === id);
    if (person) return { gen, person };
  }
  throw new FamilyEditError(`找不到人物：${id}`);
}

/** 本世的人；找不到就报错。 */
function personIn(gen: Generation, id: string): Person {
  const person = gen.p.find((p) => p.id === id);
  if (!person) throw new FamilyEditError(`第 ${gen.n} 世找不到人物：${id}`);
  return person;
}

/** 找世桶；不存在就按从 1 起的顺序补齐（目标世之前的空世一起补）。 */
function ensureGen(family: Family, n: number): Generation {
  if (!Number.isInteger(n) || n < 1) throw new FamilyEditError(`世代号必须是大于 0 的整数，收到: ${n}`);
  while (family.g.length < n) family.g.push({ n: family.g.length + 1, p: [] });
  return family.g.find((g) => g.n === n)!;
}

/** 写可选字段：有值就裁空写入，空串就删。 */
function applyFields(target: Person, source: PersonFields): void {
  for (const key of FIELDS) {
    const value = source[key];
    if (value === undefined) continue;
    const trimmed = value.trim();
    if (trimmed === "") delete target[key];
    else target[key] = trimmed;
  }
}

/** 外嫁落在本世 `o` 表：空串删除，空表回收。 */
function applyMarriedOut(gen: Generation, id: string, value: string | undefined): void {
  if (value === undefined) return;
  const trimmed = value.trim();
  if (trimmed !== "") {
    gen.o = gen.o ?? {};
    gen.o[id] = trimmed;
    return;
  }
  if (!gen.o) return;
  delete gen.o[id];
  if (Object.keys(gen.o).length === 0) delete gen.o;
}

const householdOf = (gen: Generation, id: string): string[] | undefined =>
  gen.m?.find((row) => row.includes(id));

/** 生父链接：`c` 写在父辈那一代，所以要在全项目里找。 */
function bioParentOf(family: Family, id: string): { gen: Generation; parent: string } | undefined {
  for (const gen of family.g) {
    for (const [parent, kids] of Object.entries(gen.c ?? {})) if (kids.includes(id)) return { gen, parent };
  }
  return undefined;
}

/** 把两人挂进同一户：已有户就追加配氏，否则新开一户（丈夫在 row[0]）。 */
function attachSpouse(gen: Generation, first: string, second: string): void {
  const a = personIn(gen, first);
  const b = personIn(gen, second);
  if (a.sex === b.sex) throw new FamilyEditError(`配偶必须是一男一女（${a.name} 与 ${b.name} 同性别）`);
  const own = householdOf(gen, first);
  if (own) {
    if (own.includes(second)) throw new FamilyEditError("这一对已经在同一户里");
    if (own[0] !== first) throw new FamilyEditError(`${a.name} 已在另一户里，一人只能有一户婚配`);
    own.push(second);
    return;
  }
  const other = householdOf(gen, second);
  if (other) {
    if (other[0] !== second) throw new FamilyEditError(`${b.name} 已在另一户里，一人只能有一户婚配`);
    other.push(first);
    return;
  }
  gen.m = gen.m ?? [];
  gen.m.push(a.sex === "m" ? [a.id, b.id] : [b.id, a.id]);
}

/** 解除婚配；解除户主就整户解除，解除配氏只去掉那一位（只剩一人也整行去掉）。 */
function detachSpouse(gen: Generation, id: string, partnerId: string): boolean {
  const row = gen.m?.find((r) => r.includes(id) && r.includes(partnerId));
  if (!row) return false;
  const filtered = row.filter((member) => member !== partnerId);
  gen.m =
    partnerId === row[0] || filtered.length <= 1
      ? gen.m!.filter((r) => r !== row)
      : gen.m!.map((r) => (r === row ? filtered : r));
  if (gen.m.length === 0) delete gen.m;
  return true;
}

/** 挂子女 / 出嗣：写在父辈那一代，数组末尾即最幼。 */
function attachChild(gen: Generation, parent: string, kid: string, table: "c" | "a"): void {
  gen[table] = gen[table] ?? {};
  const kids = gen[table]![parent] ?? [];
  if (kids.includes(kid)) throw new FamilyEditError(`这条${table === "c" ? "亲子" : "出嗣"}关系已存在`);
  gen[table]![parent] = [...kids, kid];
}

function detachChild(gen: Generation, parent: string, kid: string, table: "c" | "a"): boolean {
  const kids = gen[table]?.[parent];
  if (!kids?.includes(kid)) return false;
  const filtered = kids.filter((k) => k !== kid);
  if (filtered.length > 0) gen[table]![parent] = filtered;
  else {
    delete gen[table]![parent];
    if (Object.keys(gen[table]!).length === 0) delete gen[table];
  }
  return true;
}

/** 这个人当生父 / 嗣父挂着的孩子数。 */
function dependentsOf(family: Family, id: string): number {
  let count = 0;
  for (const gen of family.g) count += (gen.c?.[id]?.length ?? 0) + (gen.a?.[id]?.length ?? 0);
  return count;
}

/** 加一个人。返回新家族与新 id。 */
export function addPerson(family: Family, options: AddOptions): { family: Family; id: string } {
  const next = clone(family);
  const name = options.name.trim();
  if (!name) throw new FamilyEditError("缺少姓名");

  const father = options.father ? locate(next, options.father) : undefined;
  const spouse = options.spouse ? locate(next, options.spouse) : undefined;
  const adoptFather = options.adoptFather ? locate(next, options.adoptFather) : undefined;

  // 世代：父 / 嗣父 + 1，配同世，纯 --gen 只在没有参照人时作锚点
  const genNumber = father
    ? father.gen.n + 1
    : spouse
      ? spouse.gen.n
      : adoptFather
        ? adoptFather.gen.n + 1
        : (options.gen ?? 1);
  if (spouse && spouse.gen.n !== genNumber) {
    throw new FamilyEditError(`配偶与父亲推不出同一世：配偶在 ${spouse.gen.n} 世，父在 ${father!.gen.n} 世`);
  }
  if (adoptFather && adoptFather.gen.n + 1 !== genNumber) {
    throw new FamilyEditError(`嗣父必须在第 ${genNumber - 1} 世（${adoptFather.person.name} 在第 ${adoptFather.gen.n} 世）`);
  }

  const sex = options.sex ?? (spouse ? opposite(spouse.person.sex) : "m");
  if (spouse && spouse.person.sex === sex) throw new FamilyEditError(`配偶必须是一男一女：${spouse.person.name} 也是同性`);

  const gen = ensureGen(next, genNumber);
  const id = options.id ?? nextPersonId(next, genNumber, name);
  if (usedIds(next).has(id)) throw new FamilyEditError(`id 已存在：${id}`);

  const person: Person = { id, name, sex };
  applyFields(person, options);
  gen.p.push(person);
  applyMarriedOut(gen, id, options.marriedOut);

  if (father) {
    if (father.person.sex === "f") throw new FamilyEditError(`父亲必须是男性：${father.person.name}`);
    attachChild(father.gen, father.person.id, id, "c");
  }
  if (spouse) attachSpouse(spouse.gen, spouse.person.id, id);
  if (adoptFather) attachChild(adoptFather.gen, adoptFather.person.id, id, "a");
  return { family: next, id };
}

/** 改父的前置检查：有婚配、有子女、嗣父不在新父世的人不能直接搬世。 */
function assertMovable(family: Family, id: string, newGen: number, name: string): void {
  const { gen } = locate(family, id);
  const row = householdOf(gen, id);
  if (row && row.length > 1) {
    throw new FamilyEditError(`${name} 有婚配在户，改父会破坏同世约束：请先 --remove-spouse`);
  }
  const kids = dependentsOf(family, id);
  if (kids > 0) throw new FamilyEditError(`${name} 有 ${kids} 个子女 / 嗣子，改父会让它们跨两代：请先处理子女`);
  for (const adopter of indexFamily(family).adoptersOf.get(id) ?? []) {
    if (locate(family, adopter).gen.n !== newGen - 1) {
      throw new FamilyEditError(`${name} 的嗣父 ${adopter} 不在第 ${newGen - 1} 世，改父会破坏出嗣约束`);
    }
  }
}

/** 把人迁到目标世：从旧桶取出、插入新桶，外嫁记录跟着走。 */
function moveToGeneration(family: Family, id: string, targetNumber: number): Generation {
  const from = locate(family, id);
  if (from.gen.n === targetNumber) return from.gen;
  const marriedOut = from.gen.o?.[id];
  applyMarriedOut(from.gen, id, "");
  from.gen.p = from.gen.p.filter((p) => p.id !== id);

  const target = ensureGen(family, targetNumber);
  target.p.push(from.person);
  if (marriedOut !== undefined) applyMarriedOut(target, id, marriedOut);
  return target;
}

/** 同辈调序：1 起。有生父就调 `c[父]` 的位次，否则调本世 `p` 的顺序。 */
function reorder(family: Family, id: string, order: number): void {
  const { gen } = locate(family, id);
  const link = bioParentOf(family, id);
  const list = link ? link.gen.c![link.parent]! : gen.p.map((p) => p.id);
  if (!Number.isInteger(order) || order < 1 || order > list.length) {
    throw new FamilyEditError(`--order 必须在 1..${list.length} 之间，收到: ${order}`);
  }
  const moved = list.filter((x) => x !== id);
  moved.splice(order - 1, 0, id);
  if (link) link.gen.c![link.parent] = moved;
  else gen.p = moved.map((childId) => personIn(gen, childId));
}

/** 改一个人：字段、父（连带迁世并重挂 `c`）、排行、配偶、嗣父、外嫁。 */
export function editPerson(family: Family, id: string, options: EditOptions): Family {
  const next = clone(family);
  const { gen, person } = locate(next, id);

  if (options.name !== undefined) {
    const name = options.name.trim();
    if (!name) throw new FamilyEditError("姓名不能为空");
    person.name = name;
  }
  if (options.sex !== undefined && options.sex !== person.sex) {
    if (householdOf(gen, id)) throw new FamilyEditError(`${person.name} 有婚配在户，改性别会破坏婚配：请先解除婚配`);
    if (person.sex === "m" && (gen.c?.[id]?.length ?? 0) > 0) {
      throw new FamilyEditError(`${person.name} 挂有亲生子女，改性别会破坏父亲约束：请先处理子女`);
    }
    person.sex = options.sex;
  }
  applyFields(person, options);
  applyMarriedOut(gen, id, options.marriedOut);

  if (options.father !== undefined) {
    const link = bioParentOf(next, id);
    const fatherId = options.father.trim();
    if (fatherId === "") {
      if (link) detachChild(link.gen, link.parent, id, "c");
    } else if (fatherId === id) {
      throw new FamilyEditError("不能把自己设为自己的父亲");
    } else if (link?.parent !== fatherId) {
      const father = locate(next, fatherId);
      if (father.person.sex === "f") throw new FamilyEditError(`父亲必须是男性：${father.person.name}`);
      assertMovable(next, id, father.gen.n + 1, person.name);
      if (link) detachChild(link.gen, link.parent, id, "c");
      moveToGeneration(next, id, father.gen.n + 1);
      attachChild(father.gen, fatherId, id, "c");
    }
  }

  if (options.adoptFather !== undefined) {
    for (const adopter of indexFamily(next).adoptersOf.get(id) ?? []) {
      detachChild(locate(next, adopter).gen, adopter, id, "a");
    }
    const adoptFatherId = options.adoptFather.trim();
    if (adoptFatherId !== "") {
      if (adoptFatherId === id) throw new FamilyEditError("不能把自己设为自己的嗣父");
      const adopter = locate(next, adoptFatherId);
      const home = locate(next, id).gen.n;
      if (adopter.gen.n + 1 !== home) {
        throw new FamilyEditError(`嗣父必须在第 ${home - 1} 世（${adopter.person.name} 在第 ${adopter.gen.n} 世）`);
      }
      attachChild(adopter.gen, adoptFatherId, id, "a");
    }
  }

  if (options.removeSpouse !== undefined) {
    const partnerId = options.removeSpouse.trim();
    if (!detachSpouse(locate(next, id).gen, id, partnerId)) {
      throw new FamilyEditError(`${person.name} 与 ${partnerId} 没有婚配记录`);
    }
  }

  let current = next;
  if (options.addSpouse !== undefined) {
    const spec = options.addSpouse.trim();
    if (!spec) throw new FamilyEditError("--add-spouse 需要 id 或姓名");
    const home = locate(current, id).gen;
    const target = current.g
      .flatMap((g) => g.p.map((p) => ({ gen: g, person: p })))
      .find((entry) => entry.person.id === spec);
    if (target) {
      if (target.person.id === id) throw new FamilyEditError("不能与自己婚配");
      if (target.gen.n !== home.n) throw new FamilyEditError("婚配的两方必须在同一世");
      attachSpouse(home, id, spec);
    } else {
      const added = addPerson(current, {
        name: spec,
        gen: home.n,
        sex: opposite(home.p.find((p) => p.id === id)!.sex),
      });
      attachSpouse(added.family.g.find((g) => g.n === home.n)!, id, added.id);
      current = added.family;
    }
  }

  if (options.order !== undefined) reorder(current, id, options.order);
  return current;
}

/**
 * 删一个人并清掉全部引用（婚配位、子女、出嗣、外嫁）。
 *
 * 不级联删子女：有子女 / 嗣子时默认拦住，`--force` 才删（孩子会变成缺父，由校验报出）。
 */
export function removePerson(family: Family, id: string, options: RemoveOptions = {}): Family {
  const next = clone(family);
  const { person } = locate(next, id);
  const dependents = dependentsOf(next, id);
  if (dependents > 0 && !options.force) {
    throw new FamilyEditError(`${person.name} 有 ${dependents} 个子女 / 嗣子，删除会留下缺父：确认用 --force`);
  }

  for (const gen of next.g) {
    gen.p = gen.p.filter((p) => p.id !== id);
    if (gen.m) {
      // 删掉户主（row[0]）就整户去掉：留下「配氏当户主」的行会让婚配读成另一回事
      gen.m = gen.m.flatMap((row) => {
        if (!row.includes(id)) return [row];
        if (row[0] === id) return [];
        const filtered = row.filter((member) => member !== id);
        return filtered.length > 1 ? [filtered] : [];
      });
      if (gen.m.length === 0) delete gen.m;
    }
    for (const table of ["c", "a"] as const) {
      const record = gen[table];
      if (!record) continue;
      delete record[id];
      for (const [parent, kids] of Object.entries(record)) {
        const filtered = kids.filter((kid) => kid !== id);
        if (filtered.length === 0) delete record[parent];
        else record[parent] = filtered;
      }
      if (Object.keys(record).length === 0) delete gen[table];
    }
    if (gen.o) {
      delete gen.o[id];
      if (Object.keys(gen.o).length === 0) delete gen.o;
    }
  }
  return next;
}

/** 按姓名 / 字号 / id / 备注模糊检索。空查询返回空表。 */
export function searchPersons(family: Family, query: string): SearchHit[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const hits: SearchHit[] = [];
  for (const gen of family.g) {
    for (const person of gen.p) {
      const haystack = [person.name, person.zi, person.id, person.note].filter(Boolean).join("\n").toLowerCase();
      if (haystack.includes(needle)) {
        hits.push({ id: person.id, name: person.name, generation: gen.n, rank: person.rank, zi: person.zi });
      }
    }
  }
  return hits;
}

/** 拼详情：父、配、子女、嗣父 / 嗣子、外嫁。 */
export function personDetail(family: Family, id: string): PersonDetail {
  const { gen, person } = locate(family, id);
  const index = indexFamily(family);
  const kin = (kinId: string): Kin => ({ id: kinId, name: index.person.get(kinId)?.person.name ?? kinId });
  const fatherId = index.fatherOf.get(id);
  return {
    person,
    generation: gen.n,
    birthOrder: index.birthOrderOf.get(id),
    father: fatherId === undefined ? undefined : kin(fatherId),
    spouses: (householdOf(gen, id) ?? []).filter((member) => member !== id).map(kin),
    children: (gen.c?.[id] ?? []).map(kin),
    adopters: (index.adoptersOf.get(id) ?? []).map(kin),
    adoptedChildren: (gen.a?.[id] ?? []).map(kin),
    marriedOut: gen.o?.[id],
  };
}
