/**
 * 族谱数据格式：一个项目 = 一个 `family.toml`。
 *
 * 设计取舍（相对旧的「17 个世代目录 × persons.toml + unions + child_links」）：
 *
 * - **没有 union 实体**。婚配挂在丈夫身上（`m` 一行一户），子女挂在父亲身上（`c` 一行一父），
 *   出嗣挂在嗣父身上（`a`）。这些本来就只被这两端引用，中间再立一个 id 只是多一层跳转。
 * - **没有枚举**。外嫁是 `o` 里的一条；多配是数组次序；出嗣是孩子多挂在 `a` 里。
 *   旧格式的 `kind`（4 + 3 值）、`gaps`（8 值）、`status`（6 值）在真实数据里登记率为 0，全删。
 * - **字段 7 个**，全部在真实数据里有使用：`id`/`name`/`sex` 必有，`rank`（谱面排行原话）、
 *   `zi`（字）、`note`（住址、身份、乏嗣、女儿原文、存疑原话）、`photo` 按需。
 *   旧的 23 个字段里，生卒 8 项、`given_name`/`origin`/`residence`/`uncertain`/`gaps`/`status`/
 *   `sort_order`/`photos` 在 767 人里使用率全为 0，删；将来要用加一条字段 + 一次迁移即可。
 * - **一人一行**（inline table），改一个人只动一行，diff 干净。
 *
 * 校验只剩 5 条：id 唯一且世代连续、引用存在、挂靠跨一代、男性有父、一人一户。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse as parseToml } from "smol-toml";

export type Sex = "m" | "f";

/** 一个人。除 `id`/`name`/`sex` 外都可缺，缺就不写。 */
export type Person = {
  id: string;
  name: string;
  sex: Sex;
  /** 谱面排行原话：长子、次子、长女…谱上没写就不填。 */
  rank?: string;
  /** 字。全谱只有 33 人有。 */
  zi?: string;
  /** 生：谱面原话（「明永乐年间」「光緒甲辰」）或年份数字。 */
  born?: string;
  /** 卒：同 `born`。 */
  died?: string;
  /** 谱上原话里不属于其他字段的部分：住址、身份、乏嗣、女儿出适原文、存疑字。 */
  note?: string;
  /** 相对项目根的照片路径。 */
  photo?: string;
};

/** 一世。 */
export type Generation = {
  /** 世代号，从 1 起，连续。 */
  n: number;
  /** 世代显示名：始祖、第二世…缺省按「第N世」。 */
  name?: string;
  /** 该世字派用字。 */
  char?: string;
  p: Person[];
  /** 婚配：每项一户，第一位是丈夫，其余按从右往左（第一房、第二房）。
   *  只有一人 = 成过婚但配氏未入册；一人不出现 = 未娶或未录。 */
  m?: string[][];
  /** 子女：父亲 id → 子女 id（次序即排行，右为长）。 */
  c?: Record<string, string[]>;
  /** 出嗣：嗣父 id → 嗣子 id。孩子同时在生父的 `c` 里。 */
  a?: Record<string, string[]>;
  /** 外嫁：女儿 id → 外族丈夫（只记名字与出处，不立档）。 */
  o?: Record<string, string>;
};

/** 一个项目。 */
export type Family = {
  /** 项目名（目录名，也是 CLI 的标识）。 */
  name: string;
  /** 封面谱题。缺省回退 name。 */
  title?: string;
  version?: string;
  /** 导出模板：modern / generation。缺省 modern。 */
  template?: string;
  g: Generation[];
};

// ── 解析 ────────────────────────────────────────────────────────────────────

export class FamilyParseError extends Error {
  constructor(message: string, readonly path: string) {
    super(`${path}: ${message}`);
    this.name = "FamilyParseError";
  }
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
}

/** 读 `family.toml`。形状不对就抛 `FamilyParseError`，不猜。 */
export function parseFamily(path: string): Family {
  if (!existsSync(path)) throw new FamilyParseError("文件不存在", path);
  let raw: Record<string, any>;
  try {
    raw = parseToml(readFileSync(path, "utf8")) as Record<string, any>;
  } catch (error) {
    throw new FamilyParseError(`TOML 解析失败：${(error as Error).message}`, path);
  }

  const name = asString(raw.name);
  if (!name) throw new FamilyParseError("缺少 name（项目名）", path);
  const g = raw.g;
  if (!Array.isArray(g) || g.length === 0) throw new FamilyParseError("缺少 [[g]]（世代）", path);

  return {
    name,
    title: asString(raw.title),
    version: asString(raw.version),
    template: asString(raw.template),
    g: g.map((gen: Record<string, any>, i: number) => {
      const n = typeof gen.n === "number" ? gen.n : i + 1;
      const p = (gen.p ?? []) as Array<Record<string, any>>;
      if (!Array.isArray(p)) throw new FamilyParseError(`第 ${n} 世的 p 不是数组`, path);
      return {
        n,
        name: asString(gen.name),
        char: asString(gen.char),
        p: p.map((person) => {
          const id = asString(person.id);
          const personName = asString(person.name);
          const sex = person.sex;
          if (!id) throw new FamilyParseError(`第 ${n} 世有人缺 id`, path);
          if (!personName) throw new FamilyParseError(`${id} 缺 name`, path);
          if (sex !== "m" && sex !== "f") throw new FamilyParseError(`${id} 的 sex 必须是 m 或 f`, path);
          return {
            id,
            name: personName,
            sex,
            rank: asString(person.rank),
            zi: asString(person.zi),
            born: asString(person.born),
            died: asString(person.died),
            note: asString(person.note),
            photo: asString(person.photo),
          } satisfies Person;
        }),
        m: Array.isArray(gen.m) ? (gen.m as unknown[][]).map((row) => row.map(String)) : undefined,
        c: gen.c as Record<string, string[]> | undefined,
        a: gen.a as Record<string, string[]> | undefined,
        o: gen.o as Record<string, string> | undefined,
      } satisfies Generation;
    }),
  };
}

// ── 序列化 ──────────────────────────────────────────────────────────────────

const escape = (s: string): string => JSON.stringify(s);

function inlinePerson(person: Person): string {
  const parts = [`id = ${escape(person.id)}`, `name = ${escape(person.name)}`, `sex = ${escape(person.sex)}`];
  if (person.rank !== undefined) parts.push(`rank = ${escape(person.rank)}`);
  if (person.zi !== undefined) parts.push(`zi = ${escape(person.zi)}`);
  if (person.born !== undefined) parts.push(`born = ${escape(person.born)}`);
  if (person.died !== undefined) parts.push(`died = ${escape(person.died)}`);
  if (person.note !== undefined) parts.push(`note = ${escape(person.note)}`);
  if (person.photo !== undefined) parts.push(`photo = ${escape(person.photo)}`);
  return `  { ${parts.join(", ")} },`;
}

/** 写成 `family.toml` 文本。手写序列化是为了控制「一人一行」的版式。 */
export function serializeFamily(family: Family): string {
  const out: string[] = [];
  out.push(`name = ${escape(family.name)}`);
  if (family.title !== undefined) out.push(`title = ${escape(family.title)}`);
  if (family.version !== undefined) out.push(`version = ${escape(family.version)}`);
  if (family.template !== undefined) out.push(`template = ${escape(family.template)}`);

  for (const gen of family.g) {
    out.push("");
    // 导航横幅：1500 行的文件里，帮人快速定位一世
    const names = gen.p.filter((p) => p.sex === "m").slice(0, 4).map((p) => p.name);
    const label = gen.name ?? `第${gen.n}世`;
    out.push(`# ══ ${label}${names.length > 0 ? " · " + names.join(" ") + (gen.p.filter((p) => p.sex === "m").length > 4 ? " …" : "") : ""}`);
    out.push("[[g]]");
    out.push(`n = ${gen.n}`);
    if (gen.name !== undefined) out.push(`name = ${escape(gen.name)}`);
    if (gen.char !== undefined) out.push(`char = ${escape(gen.char)}`);
    out.push("p = [");
    for (const person of gen.p) out.push(inlinePerson(person));
    out.push("]");
    if (gen.m && gen.m.length > 0) {
      out.push("m = [");
      for (const row of gen.m) out.push(`  [${row.map(escape).join(", ")}],`);
      out.push("]");
    }
    if (gen.c && Object.keys(gen.c).length > 0) {
      out.push("c = {");
      for (const [father, kids] of Object.entries(gen.c)) {
        out.push(`  ${escape(father)} = [${kids.map(escape).join(", ")}],`);
      }
      out.push("}");
    }
    if (gen.a && Object.keys(gen.a).length > 0) {
      out.push("a = {");
      for (const [adopter, kids] of Object.entries(gen.a)) {
        out.push(`  ${escape(adopter)} = [${kids.map(escape).join(", ")}],`);
      }
      out.push("}");
    }
    if (gen.o && Object.keys(gen.o).length > 0) {
      out.push("o = {");
      for (const [daughter, husband] of Object.entries(gen.o)) {
        out.push(`  ${escape(daughter)} = ${escape(husband)},`);
      }
      out.push("}");
    }
  }
  return out.join("\n") + "\n";
}

/** 写盘。 */
export function writeFamily(family: Family, path: string): void {
  writeFileSync(path, serializeFamily(family), "utf8");
}

// ── 索引 ────────────────────────────────────────────────────────────────────

export type FamilyIndex = {
  /** id → 人 + 所属世代。 */
  person: Map<string, { person: Person; gen: Generation }>;
  /** id → 娶入的配氏（婚姻里不是丈夫的那一方）。 */
  marriedIn: Set<string>;
  /** id → 外嫁的女儿。 */
  marriedOut: Set<string>;
  /** 孩子 id → 生父 id。 */
  fatherOf: Map<string, string>;
  /** 孩子 id → 嗣父 id 列表。 */
  adoptersOf: Map<string, string[]>;
};

export function indexFamily(family: Family): FamilyIndex {
  const person = new Map<string, { person: Person; gen: Generation }>();
  for (const gen of family.g) for (const p of gen.p) person.set(p.id, { person: p, gen });

  const marriedIn = new Set<string>();
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      for (let i = 1; i < row.length; i++) marriedIn.add(row[i]);
    }
  }

  const marriedOut = new Set<string>();
  for (const gen of family.g) for (const id of Object.keys(gen.o ?? {})) marriedOut.add(id);

  const fatherOf = new Map<string, string>();
  const adoptersOf = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      for (const kid of kids) fatherOf.set(kid, father);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) {
        const list = adoptersOf.get(kid) ?? [];
        list.push(adopter);
        adoptersOf.set(kid, list);
      }
    }
  }

  return { person, marriedIn, marriedOut, fatherOf, adoptersOf };
}

// ── 校验（4 条） ────────────────────────────────────────────────────────────

export type FamilyIssue = {
  level: "error" | "warning";
  message: string;
  id?: string;
};

/**
 * 4 条规则，全部可判：
 *
 * 1. `id` 唯一、非空；世代号从 1 起连续。
 * 2. `m`/`c`/`a`/`o` 引用的 id 都存在。
 * 3. `c`/`a` 的子是「父世 + 1」；`m` 的丈夫与配氏同一世。
 * 4. 非第一世、非娶入的配氏、非外嫁的女儿，都必须有父（出现在某个 `c` 或 `a` 里）。
 * 5. 一个人只能出现在一户婚配里（多配写在同一行）。
 */
export function validateFamily(family: Family): FamilyIssue[] {
  const issues: FamilyIssue[] = [];
  const err = (message: string, id?: string) => issues.push({ level: "error", message, id });

  // 1. id 唯一；世代连续
  const seen = new Set<string>();
  for (const gen of family.g) {
    for (const p of gen.p) {
      if (seen.has(p.id)) err(`id 重复：${p.id}`, p.id);
      seen.add(p.id);
    }
  }
  family.g.forEach((gen, i) => {
    if (gen.n !== i + 1) err(`世代号不连续：第 ${i + 1} 个 [[g]] 写的是 n = ${gen.n}`);
  });

  const { person, marriedIn, marriedOut, fatherOf, adoptersOf } = indexFamily(family);
  const genOf = (id: string) => person.get(id)?.gen.n;

  // 2 + 3. 引用存在与跨一代
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      if (row.length === 0) err(`第 ${gen.n} 世有一户婚配是空的`);
      for (const id of row) {
        if (!person.has(id)) err(`婚配引用了不存在的人：${id}`, id);
        else if (genOf(id) !== gen.n) err(`婚配的一方不在第 ${gen.n} 世：${id}`, id);
      }
      if (new Set(row).size !== row.length) err(`同一户婚配里出现了同一个人：${row.join("、")}`, row[0]);
    }
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      if (!person.has(father)) err(`子女栏的父亲不存在：${father}`, father);
      for (const kid of kids) {
        if (!person.has(kid)) err(`子女不存在：${kid}`, kid);
        else if (genOf(kid) !== gen.n + 1) err(`${kid} 应为第 ${gen.n + 1} 世，实际第 ${genOf(kid)} 世`, kid);
      }
      if (new Set(kids).size !== kids.length) err(`${father} 的子女栏里有重复`, father);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      if (!person.has(adopter)) err(`出嗣栏的嗣父不存在：${adopter}`, adopter);
      for (const kid of kids) {
        if (!person.has(kid)) err(`嗣子不存在：${kid}`, kid);
        else if (genOf(kid) !== gen.n + 1) err(`嗣子 ${kid} 应为第 ${gen.n + 1} 世`, kid);
      }
    }
    for (const daughter of Object.keys(gen.o ?? {})) {
      if (!person.has(daughter)) err(`外嫁引用了不存在的人：${daughter}`, daughter);
    }
  }

  // 4. 父链
  for (const gen of family.g) {
    if (gen.n === 1) continue;
    for (const p of gen.p) {
      if (marriedIn.has(p.id) || marriedOut.has(p.id)) continue;
      if (fatherOf.has(p.id) || adoptersOf.has(p.id)) continue;
      err(`第 ${gen.n} 世 ${p.name} 没有父（不在任何 c 或 a 里）`, p.id);
    }
  }

  // 5. 一个人只能有一户婚配（多配写在同一行）
  for (const gen of family.g) {
    const seenInRow = new Set<string>();
    for (const row of gen.m ?? []) {
      for (const id of row) {
        if (seenInRow.has(id)) {
          const target = person.get(id)?.person;
          err(`第 ${gen.n} 世 ${target?.name ?? id} 出现在多户婚配里；多配应写在同一行`, id);
        }
        seenInRow.add(id);
      }
    }
  }

  return issues;
}

/** 统计，给 CLI 与报告用。 */
export function familyStats(family: Family) {
  const people = family.g.reduce((n, g) => n + g.p.length, 0);
  let households = 0;
  let wives = 0;
  let children = 0;
  let adopted = 0;
  let out = 0;
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      households++;
      wives += Math.max(0, row.length - 1);
    }
    for (const kids of Object.values(gen.c ?? {})) children += kids.length;
    for (const kids of Object.values(gen.a ?? {})) adopted += kids.length;
    out += Object.keys(gen.o ?? {}).length;
  }
  return { generations: family.g.length, people, households, wives, children, adopted, marriedOut: out };
}
