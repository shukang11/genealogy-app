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
import type { Relationship } from "./types";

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

/** 从人物页加亲属时，目标要么新建一个人，要么选一个已有的人。 */
export type RelativeTarget =
  | { mode: "new"; person: Omit<NewPerson, "gen"> }
  | { mode: "existing"; id: string };

/** `addRelative` 的三种关系；child 支持 0-based 插入位。 */
export type AddRelativeSpec =
  | { kind: "parent"; target: RelativeTarget }
  | { kind: "spouse"; target: RelativeTarget }
  | { kind: "child"; target: RelativeTarget; position?: number };

export type AddRelativeResult = {
  family: Family;
  /** 新人的 id；选已有目标时是目标本人的 id。 */
  personId: string;
  relation: Relationship;
};

/** 三步向导第 1 步的本人字段。 */
export type DraftPerson = {
  generation: number;
  name: string;
  sex: Sex;
  rank?: string;
  zi?: string;
  born?: string;
  died?: string;
  note?: string;
  photo?: string;
};

/** 三步向导第 2 步的关系行；父母只允许选已有。 */
export type DraftRelation =
  | { kind: "parent"; target: { mode: "existing"; id: string } }
  | { kind: "spouse"; target: RelativeTarget }
  | {
      kind: "child";
      target: RelativeTarget;
      position?: number;
      /** 只允许「新建女儿」；由调用方合并到新人的 o 表。 */
      marriedTo?: string;
    };

export type AddPersonWithRelationsSpec = {
  person: DraftPerson;
  relations: DraftRelation[];
};

export type AddedPersonSummary = {
  id: string;
  name: string;
  generation: number;
  sex: Sex;
  role: "self" | "parent" | "spouse" | "child";
};

export type AddedRelationSummary = {
  kind: "parent" | "spouse" | "child";
  targetMode: "new" | "existing";
  targetId: string;
  targetName: string;
  generation: number;
  relation: Relationship;
  position?: number;
  marriedTo?: string;
};

export type AddPersonWithRelationsResult = {
  family: Family;
  personId: string;
  addedPersons: AddedPersonSummary[];
  addedRelations: AddedRelationSummary[];
  /** 阻断错误：dry-run 展示；commit 必须拒绝。 */
  errors: string[];
  /** 软提醒（如未填排行）。 */
  warnings: string[];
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
  | { type: "spouse"; person1: string; person2: string }
  | { type: "parent_child"; parent: string; child: string }
  | { type: "adoption"; adopter: string; child: string }
  | { type: "married_out"; daughter: string; externalHusband: string };

/** 把任意顺序的两端按性别排成 (丈夫, 妻子)；同性/缺性别直接报错。 */
function spousePair(family: Family, person1: string, person2: string): {
  husband: { gen: Generation; person: Person };
  wife: { gen: Generation; person: Person };
} {
  if (person1 === person2) throw new FamilyEditError("不能与自己婚配");
  const a = requirePerson(family, person1);
  const b = requirePerson(family, person2);
  if (a.gen.n !== b.gen.n) throw new FamilyEditError("婚配的两方必须在同一世");
  const husband = a.person.sex === "m" ? a : b.person.sex === "m" ? b : null;
  const wife = a.person.sex === "f" ? a : b.person.sex === "f" ? b : null;
  if (!husband || !wife) {
    throw new FamilyEditError("配偶必须是一男一女（当前两人同性或缺少性别）");
  }
  return { husband, wife };
}

/** 找到包含某人的婚配行（一人只能在一户）。 */
function spouseRowOf(family: Family, id: string): { gen: Generation; row: string[] } | null {
  for (const gen of family.g) {
    const row = gen.m?.find((r) => r.includes(id));
    if (row) return { gen, row };
  }
  return null;
}

/** 确保第 n 世存在；只允许在末尾补一世（与 Project.addGeneration 一致）。 */
function ensureGeneration(family: Family, n: number): void {
  if (family.g.some((g) => g.n === n)) return;
  if (n !== family.g.length + 1) throw new FamilyEditError(`第 ${n} 世不存在`);
  family.g.push({ n, name: `第${n}世`, p: [] });
}

/** 加一条关系。语义按 `docs/SPEC.md` §2 的四张表落位。 */
export function addRelation(family: Family, input: RelationInput): Family {
  const next = clone(family);

  switch (input.type) {
    case "spouse": {
      const { husband, wife } = spousePair(next, input.person1, input.person2);
      const maleRow = spouseRowOf(next, husband.person.id);
      const femaleRow = spouseRowOf(next, wife.person.id);
      if (maleRow && femaleRow && maleRow.row !== femaleRow.row) {
        throw new FamilyEditError("两人已经在不同的婚配户里");
      }
      if (femaleRow && femaleRow.row[0] !== husband.person.id) {
        throw new FamilyEditError("女方已经在另一户里");
      }
      const gen = husband.gen;
      gen.m = gen.m ?? [];
      const row = gen.m.find((r) => r[0] === husband.person.id);
      if (row) {
        if (row.includes(wife.person.id)) throw new FamilyEditError("这一对已经在同一户里");
        row.push(wife.person.id);
      } else {
        gen.m.push([husband.person.id, wife.person.id]);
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

function moveChild(family: Family, parentId: string, childId: string, position: number): Family {
  const { gen } = requirePerson(family, parentId);
  const kids = gen.c?.[parentId];
  if (!kids || !kids.includes(childId)) throw new FamilyEditError("子女关系不存在");
  const without = kids.filter((id) => id !== childId);
  without.splice(position, 0, childId);
  gen.c![parentId] = without;
  return family;
}

/**
 * 从某个人出发加一位亲属：新建或选已有，一次返回新家族、目标 id 与关系。
 *
 * 纯函数；任何一步失败都抛错，调用方拿不到半成品（原 `family` 不被修改）。
 * 复用 `addPerson` / `addRelation`，不另立关系模型。
 */
export function addRelative(
  family: Family,
  anchorId: string,
  spec: AddRelativeSpec,
): AddRelativeResult {
  const anchor = requirePerson(family, anchorId);

  if (spec.kind === "parent") {
    const targetGen = anchor.gen.n - 1;
    if (targetGen < 1) throw new FamilyEditError("第 1 世没有上一世，不能加父/母");
    if (spec.target.mode === "existing") {
      const target = requirePerson(family, spec.target.id);
      if (target.gen.n !== targetGen) {
        throw new FamilyEditError(`父/母必须在第 ${targetGen} 世`);
      }
      const next = addRelation(family, {
        type: "parent_child",
        parent: spec.target.id,
        child: anchorId,
      });
      return {
        family: next,
        personId: spec.target.id,
        relation: { type: "parent_child", parent: spec.target.id, child: anchorId },
      };
    }
    const added = addPerson(family, { ...spec.target.person, gen: targetGen });
    const next = addRelation(added.family, {
      type: "parent_child",
      parent: added.id,
      child: anchorId,
    });
    return {
      family: next,
      personId: added.id,
      relation: { type: "parent_child", parent: added.id, child: anchorId },
    };
  }

  if (spec.kind === "spouse") {
    if (spec.target.mode === "existing") {
      const next = addRelation(family, {
        type: "spouse",
        person1: anchorId,
        person2: spec.target.id,
      });
      const pair = spousePair(next, anchorId, spec.target.id);
      return {
        family: next,
        personId: spec.target.id,
        relation: {
          type: "spouse",
          person1: pair.husband.person.id,
          person2: pair.wife.person.id,
        },
      };
    }
    const added = addPerson(family, { ...spec.target.person, gen: anchor.gen.n });
    const next = addRelation(added.family, {
      type: "spouse",
      person1: anchorId,
      person2: added.id,
    });
    const pair = spousePair(next, anchorId, added.id);
    return {
      family: next,
      personId: added.id,
      relation: {
        type: "spouse",
        person1: pair.husband.person.id,
        person2: pair.wife.person.id,
      },
    };
  }

  // child
  const targetGen = anchor.gen.n + 1;
  const kids = anchor.gen.c?.[anchorId] ?? [];
  if (spec.position !== undefined) {
    if (!Number.isInteger(spec.position) || spec.position < 0 || spec.position > kids.length) {
      throw new FamilyEditError("插入位置超出范围");
    }
  }

  if (spec.target.mode === "existing") {
    const target = requirePerson(family, spec.target.id);
    if (target.gen.n !== targetGen) {
      throw new FamilyEditError(`子女必须在第 ${targetGen} 世`);
    }
    if (kids.includes(spec.target.id)) throw new FamilyEditError("这条亲子关系已存在");
    let next = addRelation(family, {
      type: "parent_child",
      parent: anchorId,
      child: spec.target.id,
    });
    if (spec.position !== undefined) {
      next = moveChild(next, anchorId, spec.target.id, spec.position);
    }
    return {
      family: next,
      personId: spec.target.id,
      relation: { type: "parent_child", parent: anchorId, child: spec.target.id },
    };
  }

  let working = family;
  if (!family.g.some((g) => g.n === targetGen)) {
    working = clone(family);
    ensureGeneration(working, targetGen);
  }
  const added = addPerson(working, { ...spec.target.person, gen: targetGen });
  let next = addRelation(added.family, {
    type: "parent_child",
    parent: anchorId,
    child: added.id,
  });
  if (spec.position !== undefined) {
    next = moveChild(next, anchorId, added.id, spec.position);
  }
  return {
    family: next,
    personId: added.id,
    relation: { type: "parent_child", parent: anchorId, child: added.id },
  };
}

/**
 * 三步向导的原子写：先建本人，再按顺序建立关系。
 *
 * 纯函数；任何一步失败都抛错，原 `family` 不变。复用 addPerson /
 * addRelative（后者复用 addRelation），不另立关系模型。父母只允许 existing。
 */
export function addPersonWithRelations(
  family: Family,
  spec: AddPersonWithRelationsSpec,
): AddPersonWithRelationsResult {
  const generation = spec.person.generation;
  if (!Number.isInteger(generation) || generation < 1) {
    throw new FamilyEditError("世代必须是正整数");
  }

  let working = family;
  if (!family.g.some((g) => g.n === generation)) {
    working = clone(family);
    ensureGeneration(working, generation);
  }

  const main = addPerson(working, {
    gen: generation,
    name: spec.person.name,
    sex: spec.person.sex,
    rank: spec.person.rank,
    zi: spec.person.zi,
    born: spec.person.born,
    died: spec.person.died,
    note: spec.person.note,
    photo: spec.person.photo,
  });
  let current = main.family;
  const personId = main.id;
  const addedPersons: AddedPersonSummary[] = [
    {
      id: personId,
      name: spec.person.name.trim(),
      generation,
      sex: spec.person.sex,
      role: "self",
    },
  ];
  const addedRelations: AddedRelationSummary[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  let hasParent = false;
  let hasSpouse = false;

  for (const rel of spec.relations) {
    let target: RelativeTarget = rel.target;
    if (rel.kind === "parent") {
      if (target.mode !== "existing") {
        throw new FamilyEditError("父母只能选择已有族人");
      }
      hasParent = true;
    }
    if (rel.kind === "spouse") hasSpouse = true;

    let marriedTo: string | undefined;
    if (rel.kind === "child" && rel.marriedTo !== undefined) {
      marriedTo = rel.marriedTo.trim();
      if (marriedTo === "") marriedTo = undefined;
      if (marriedTo !== undefined) {
        if (target.mode !== "new") {
          throw new FamilyEditError("选已有子女不能同时设置出嫁");
        }
        if (target.person.sex !== "f") {
          throw new FamilyEditError("出嫁只适用于女儿");
        }
        target = { mode: "new", person: { ...target.person, marriedTo } };
      }
    }

    const result = addRelative(current, personId, {
      kind: rel.kind,
      target,
      position: rel.kind === "child" ? rel.position : undefined,
    });
    current = result.family;
    const targetPerson = requirePerson(current, result.personId);
    if (target.mode === "new") {
      addedPersons.push({
        id: result.personId,
        name: targetPerson.person.name,
        generation: targetPerson.gen.n,
        sex: targetPerson.person.sex,
        role: rel.kind === "parent" ? "parent" : rel.kind === "spouse" ? "spouse" : "child",
      });
    }
    addedRelations.push({
      kind: rel.kind,
      targetMode: target.mode,
      targetId: result.personId,
      targetName: targetPerson.person.name,
      generation: targetPerson.gen.n,
      relation: result.relation,
      position: rel.kind === "child" ? rel.position : undefined,
      marriedTo,
    });
  }

  // 主人物第 2 世以上没有父母：男性/未婚女性会被 validateFamily 报缺父；已婚入女性豁免。
  const mainIsMarriedIn = spec.person.sex === "f" && hasSpouse;
  if (generation > 1 && !hasParent && !mainIsMarriedIn) {
    errors.push(
      `第 ${generation} 世 ${spec.person.name.trim()} 没有父/母；请先在第 2 步补父亲/母亲`,
    );
  }
  for (const rel of spec.relations) {
    if (
      rel.kind === "child" &&
      rel.target.mode === "new" &&
      !(rel.target.person.rank && rel.target.person.rank.trim() !== "")
    ) {
      warnings.push(`子女 ${rel.target.person.name.trim()} 未填排行`);
    }
  }

  return {
    family: current,
    personId,
    addedPersons,
    addedRelations,
    errors,
    warnings,
  };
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
      const first = requirePerson(next, input.person1);
      const row = first.gen.m?.find((r) => r.includes(input.person1) && r.includes(input.person2));
      if (row) {
        // 删掉「不是户主」的那一端；顺序无关，户主永远是 row[0]。
        const toRemove = row[0] === input.person1 ? input.person2 : input.person1;
        const filtered = row.filter((member) => member !== toRemove);
        if (filtered.length !== row.length) {
          removed = true;
          // 同上：两人以上的行删到只剩一人就整行去掉
          first.gen.m = filtered.length > 1 ? first.gen.m!.map((r) => (r === row ? filtered : r)) : first.gen.m!.filter((r) => r !== row);
          if (first.gen.m.length === 0) delete first.gen.m;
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
