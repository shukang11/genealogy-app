/**
 * 单文件模型的写操作。
 *
 * 全部是**纯函数**：输入 `Family` 与操作参数，返回新的 `Family`，不读盘不写盘。
 * 落盘由调用方用 `writeFamily()` 完成，这样每个操作都能单独测。
 *
 * 与旧布局的写回（`TomlDataSource.saveGeneration` 整代覆盖）不同，这里按
 * 「加一个人 / 加一条关系 / 删一条关系」这类**用户动作**定义，一次改一处。
 */
import type { Family, Generation, Person, Sex } from "./family";

export class FamilyEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FamilyEditError";
  }
}

/** 拼音化：只用于给新 id 造一个可读后缀。 */
export function slugify(name: string): string {
  const ascii = /^[a-z0-9-]+$/i.test(name);
  if (ascii) return name.toLowerCase();
  // 中文没有通行且无依赖的拼音表，退回「组字」式短码：取码点十六进制，
  // 保持稳定、可搜索，且不与 `{世代}-{拼音}` 的人工 id 冲突。
  return [...name].map((ch) => ch.codePointAt(0)!.toString(36)).join("");
}

/** 生成同世内唯一的 id：`{世代}-{slug}`，撞车追加 `-2`、`-3`。 */
export function nextPersonId(family: Family, genNumber: number, name: string): string {
  const gen = family.g.find((g) => g.n === genNumber);
  if (!gen) throw new FamilyEditError(`第 ${genNumber} 世不存在`);
  const used = new Set(gen.p.map((p) => p.id));
  const base = `${genNumber}-${slugify(name)}`;
  let id = base;
  let i = 2;
  while (used.has(id)) id = `${base}-${i++}`;
  return id;
}

function clone(family: Family): Family {
  return structuredClone(family);
}

function genOf(family: Family, n: number): Generation {
  const gen = family.g.find((g) => g.n === n);
  if (!gen) throw new FamilyEditError(`第 ${n} 世不存在`);
  return gen;
}

function requirePerson(family: Family, id: string): { gen: Generation; person: Person } {
  for (const gen of family.g) {
    const person = gen.p.find((p) => p.id === id);
    if (person) return { gen, person };
  }
  throw new FamilyEditError(`找不到人物：${id}`);
}


export type NewPerson = {
  gen: number;
  name: string;
  sex: Sex;
  rank?: string;
  zi?: string;
  born?: string;
  died?: string;
  note?: string;
  /** 相对项目根的单张照片路径。 */
  photo?: string;
  /** 外嫁去向。写入本世的 `o` 表（女儿 id → 外族丈夫）。 */
  marriedTo?: string;
  /** 可选：指定 id；不给就按 `{世代}-{slug}` 生成唯一 id。 */
  id?: string;
};

/** 加一个人。返回新家族与新 id。 */
export function addPerson(family: Family, input: NewPerson): { family: Family; id: string } {
  const next = clone(family);
  const gen = genOf(next, input.gen);

  const id = input.id ?? nextPersonId(next, input.gen, input.name);
  if (gen.p.some((p) => p.id === id)) throw new FamilyEditError(`id 已存在：${id}`);

  const person: Person = { id, name: input.name, sex: input.sex };
  if (input.rank !== undefined && input.rank.trim() !== "") person.rank = input.rank.trim();
  if (input.zi !== undefined && input.zi.trim() !== "") person.zi = input.zi.trim();
  if (input.born !== undefined && input.born.trim() !== "") person.born = input.born.trim();
  if (input.died !== undefined && input.died.trim() !== "") person.died = input.died.trim();
  if (input.note !== undefined && input.note.trim() !== "") person.note = input.note.trim();
  if (input.photo !== undefined && input.photo.trim() !== "") person.photo = input.photo.trim();
  gen.p.push(person);

  // 外嫁不是 Person 字段：它属于本世的 `o` 表（女儿 id → 外族丈夫）。
  if (input.marriedTo !== undefined && input.marriedTo.trim() !== "") {
    gen.o = gen.o ?? {};
    gen.o[id] = input.marriedTo.trim();
  }

  return { family: next, id };
}

export type PersonPatch = Partial<Omit<NewPerson, "gen" | "id">>;

/** 改一个人的展示字段。不能改 id；要改 sex 要过规则 4（父链）自检。 */
export function updatePerson(family: Family, id: string, patch: PersonPatch): Family {
  const next = clone(family);
  const { gen, person } = requirePerson(next, id);
  for (const key of ["name", "rank", "zi", "born", "died", "note", "photo"] as const) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value.trim() === "") delete person[key];
    else person[key] = value.trim();
  }
  if (patch.sex !== undefined) person.sex = patch.sex;

  // 外嫁同样按「空字符串等于删」处理，落在本世 `o` 表。
  if (patch.marriedTo !== undefined) {
    const marriedTo = patch.marriedTo.trim();
    if (marriedTo === "") {
      if (gen.o) {
        delete gen.o[id];
        if (Object.keys(gen.o).length === 0) delete gen.o;
      }
    } else {
      gen.o = gen.o ?? {};
      gen.o[id] = marriedTo;
    }
  }
  return next;
}

/**
 * 删一个人，并连带清掉所有引用（婚配行里的位、子女、出嗣、外嫁）。
 *
 * 不级联删子女：孩子留在原地会变成缺父，由校验报红，交给人决定怎么处理。
 */
export function removePerson(family: Family, id: string): Family {
  const next = clone(family);
  requirePerson(next, id);

  for (const gen of next.g) {
    gen.p = gen.p.filter((p) => p.id !== id);

    if (gen.m) {
      // 两人以上的行删到只剩一人就整行去掉（一人行是「配氏未入册」的刻意写法，
      // 不能因为删了配氏就让它变成另一个意思）
      gen.m = gen.m.flatMap((row) => {
        if (!row.includes(id)) return [row];
        const filtered = row.filter((member) => member !== id);
        return filtered.length > 1 ? [filtered] : [];
      });
      if (gen.m.length === 0) delete gen.m;
    }
    for (const table of ["c", "a"] as const) {
      const record = gen[table];
      if (!record) continue;
      delete record[id];
      for (const key of Object.keys(record)) {
        record[key] = record[key].filter((kid) => kid !== id);
        if (record[key].length === 0) delete record[key];
      }
      if (Object.keys(record).length === 0) delete gen[table];
    }
    if (gen.o) {
      delete gen.o[id];
      if (Object.keys(gen.o).length === 0) delete gen.o;
    }
  }

  // 删人后可能留下「非第一世无父」的人，这是数据问题不是操作失败，交给校验报告
  return next;
}

export type RelationInput =
  | { type: "spouse"; husband: string; wife: string }
  | { type: "parent_child"; parent: string; child: string }
  | { type: "adoption"; adopter: string; child: string }
  | { type: "married_out"; daughter: string; externalHusband: string };

/** 加一条关系。语义按 `docs/SPEC.md` §2 的四张表落位。 */
export function addRelation(family: Family, input: RelationInput): Family {
  const next = clone(family);

  switch (input.type) {
    case "spouse": {
      const { gen, person: husband } = requirePerson(next, input.husband);
      const { person: wife } = requirePerson(next, input.wife);
      if (husband.sex !== "m" || wife.sex !== "f") {
        throw new FamilyEditError("婚配的第一方必须是男、第二方必须是女（谱面「男—配氏」）");
      }
      if (input.husband === input.wife) throw new FamilyEditError("不能与自己婚配");
      if (requirePersonGen(next, input.wife).gen.n !== gen.n) {
        throw new FamilyEditError("婚配的两方必须在同一世");
      }
      gen.m = gen.m ?? [];
      const row = gen.m.find((r) => r[0] === input.husband);
      if (row) {
        if (row.includes(input.wife)) throw new FamilyEditError("这一对已经在同一户里");
        row.push(input.wife);
      } else {
        gen.m.push([input.husband, input.wife]);
      }
      break;
    }
    case "parent_child": {
      const { gen } = requirePerson(next, input.parent);
      const childGen = requirePersonGen(next, input.child).gen;
      if (childGen.n !== gen.n + 1) throw new FamilyEditError("子女必须在父亲那一世的下一世");
      gen.c = gen.c ?? {};
      const kids = gen.c[input.parent] ?? [];
      if (kids.includes(input.child)) throw new FamilyEditError("这条亲子关系已存在");
      gen.c[input.parent] = [...kids, input.child];
      break;
    }
    case "adoption": {
      const { gen } = requirePerson(next, input.adopter);
      const childGen = requirePersonGen(next, input.child).gen;
      if (childGen.n !== gen.n + 1) throw new FamilyEditError("嗣子必须在嗣父那一世的下一世");
      gen.a = gen.a ?? {};
      const kids = gen.a[input.adopter] ?? [];
      if (kids.includes(input.child)) throw new FamilyEditError("这条出嗣关系已存在");
      gen.a[input.adopter] = [...kids, input.child];
      break;
    }
    case "married_out": {
      const { gen } = requirePerson(next, input.daughter);
      const external = input.externalHusband.trim();
      if (external === "") throw new FamilyEditError("外嫁要写外族丈夫");
      gen.o = gen.o ?? {};
      if (gen.o[input.daughter] !== undefined) throw new FamilyEditError("这个人已有外嫁记录");
      gen.o[input.daughter] = external;
      break;
    }
  }

  return next;
}

function requirePersonGen(family: Family, id: string): { gen: Generation; person: Person } {
  return requirePerson(family, id);
}

/** 删一条关系。找不到要删的那条就抛错，不静默成功。 */
export function removeRelation(family: Family, input: RelationInput): Family {
  const next = clone(family);
  let removed = false;

  switch (input.type) {
    case "spouse": {
      const { gen } = requirePerson(next, input.husband);
      const row = gen.m?.find((r) => r[0] === input.husband);
      if (row) {
        const filtered = row.filter((member) => member !== input.wife);
        if (filtered.length !== row.length) {
          removed = true;
          // 同上：两人以上的行删到只剩一人就整行去掉
          gen.m = filtered.length > 1 ? gen.m!.map((r) => (r === row ? filtered : r)) : gen.m!.filter((r) => r !== row);
          if (gen.m.length === 0) delete gen.m;
        }
      }
      break;
    }
    case "parent_child": {
      const { gen } = requirePerson(next, input.parent);
      const kids = gen.c?.[input.parent];
      if (kids) {
        const filtered = kids.filter((k) => k !== input.child);
        if (filtered.length !== kids.length) {
          removed = true;
          if (filtered.length === 0) {
            delete gen.c![input.parent];
            if (Object.keys(gen.c!).length === 0) delete gen.c;
          } else {
            gen.c![input.parent] = filtered;
          }
        }
      }
      break;
    }
    case "adoption": {
      const { gen } = requirePerson(next, input.adopter);
      const kids = gen.a?.[input.adopter];
      if (kids) {
        const filtered = kids.filter((k) => k !== input.child);
        if (filtered.length !== kids.length) {
          removed = true;
          gen.a![input.adopter] = filtered;
        }
      }
      break;
    }
    case "married_out": {
      const { gen } = requirePerson(next, input.daughter);
      if (gen.o?.[input.daughter] !== undefined) {
        removed = true;
        delete gen.o[input.daughter];
        if (Object.keys(gen.o).length === 0) delete gen.o;
      }
      break;
    }
  }

  if (!removed) throw new FamilyEditError("要删的关系不存在");
  return next;
}
