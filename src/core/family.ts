/**
 * 族谱数据格式：一个项目 = 一个 `family.toml`。
 *
 * 没有 union 实体（婚配挂丈夫 `m`、子女挂父亲 `c`、出嗣挂嗣父 `a`、外嫁 `o`），
 * 没有枚举（多配是次序），一人一行。
 */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parse as parseToml } from "smol-toml";

export type Sex = "m" | "f";

/** 一个人。除 `id`/`name`/`sex` 外都可缺，缺就不写。 */
export type Person = {
  id: string;
  name: string;
  sex: Sex;
  /** 谱面排行原话：长子、次子、长女… */
  rank?: string;
  /** 字。 */
  zi?: string;
  /** 生 / 卒：谱面原话（「明永乐年间」）或年份。 */
  born?: string;
  died?: string;
  /** 谱上原话里不属于其他字段的部分：住址、身份、乏嗣、存疑字。 */
  note?: string;
  /** 相对项目根的照片路径。 */
  photo?: string;
};

/** 一世，以及挂在它上面的四张关系表。 */
export type Generation = {
  /** 世代号，从 1 起，连续。 */
  n: number;
  /** 世代显示名：始祖、第二世…缺省按「第N世」。 */
  name?: string;
  /** 该世字派用字。 */
  char?: string;
  p: Person[];
  /** 婚配：每项一户，第一位是丈夫，其余按元配、继配、侧室。 */
  m?: string[][];
  /** 子女：父亲 id → 子女 id（次序即排行，右为长）。 */
  c?: Record<string, string[]>;
  /** 出嗣：嗣父 id → 嗣子 id。孩子同时在生父的 `c` 里。 */
  a?: Record<string, string[]>;
  /** 外嫁：女儿 id → 外族丈夫（只记名字，不立档）。 */
  o?: Record<string, string>;
};

/** PDF 输出配置（`family.toml` 的 `[pdf]` 扁平一层，全字段可选）。 */
export type PdfConfig = {
  font?: string;
  font_bold?: string;
  paper?: "A4" | "B5";
  font_size?: "standard" | "large";
  theme?: "print" | "classic";
  seal?: string;
  subtitle?: string;
  colophon?: string;
};

/** 一个项目。 */
export type Family = {
  name: string;
  /** 封面谱题。缺省回退 name。 */
  title?: string;
  version?: string;
  /** 导出模板：已并入融合版世代名录；字段保留只为读旧文件，不再分叉。 */
  template?: string;
  /** PDF 输出配置；`[pdf]` 表缺省即用默认版式。 */
  pdf?: PdfConfig;
  g: Generation[];
};

// ── 解析 ────────────────────────────────────────────────────────────────────

export class FamilyParseError extends Error {
  constructor(message: string, readonly path: string) {
    super(`${path}: ${message}`);
    this.name = "FamilyParseError";
  }
}

const asString = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** `Person` 里除 `id`/`name`/`sex` 外的可选字段。解析白名单与序列化共用这一份，不许各写一份。 */
const PERSON_FIELDS = ["rank", "zi", "born", "died", "note", "photo"] as const;

/** `[pdf]` 里认识的键。解析白名单与序列化共用这一份。 */
const PDF_FIELDS = [
  "font",
  "font_bold",
  "paper",
  "font_size",
  "theme",
  "seal",
  "subtitle",
  "colophon",
] as const;

/** 三层各自认识的键。`serializeFamily` 只会写这些，所以白名单外的一律不能过。 */
const KNOWN_FIELDS = {
  family: new Set<string>(["name", "title", "version", "template", "g", "pdf"]),
  generation: new Set<string>(["n", "name", "char", "p", "m", "c", "a", "o"]),
  person: new Set<string>(["id", "name", "sex", ...PERSON_FIELDS]),
  pdf: new Set<string>([...PDF_FIELDS]),
};

/**
 * 解析策略：
 *
 * - `strict`（默认）：遇到不认识的字段就抛。**写路径一律用这个**——写盘会整文件重写，
 *   放过白名单外的键就是无声删数据。
 * - `tolerant`：放过不认识的字段，只是不读它。**只读路径用这个**（`stats` / `find` / `show` /
 *   `generate`），因为本项目的原则是「校验是门、generate 是笔」：数据里有问题不该让
 *   成品生不出来，而未知字段本来就不进渲染。
 *
 * `validate` 用 `strict`：它是门，负责把键名吼出来。
 */
export type ParseMode = "strict" | "tolerant";

/**
 * 拦下不认识的字段。
 *
 * 序列化只写白名单，所以放过去的键会在下一次 `add` / `edit` 落盘时**无声消失**：
 * 文件被整体重写、没有 diff 提示、校验也照样通过。手写的 TOML 是本工具的原始输入，
 * 写路径宁可打不开，也不悄悄删数据。
 */
function rejectUnknownFields(
  record: Record<string, unknown>,
  known: ReadonlySet<string>,
  where: string,
  path: string,
): void {
  const unknown = Object.keys(record).filter((key) => !known.has(key));
  if (unknown.length === 0) return;
  throw new FamilyParseError(
    `${where}有不认识的字段：${unknown.join("、")}。写回去会把它悄悄丢掉，所以先拦下：` +
      `改到 note（备注）里，或把字段加进 src/core/family.ts 的 KNOWN_FIELDS。`,
    path,
  );
}

function asNonEmptyStringArray(value: unknown, label: string, path: string): string[] {
  if (!Array.isArray(value) || !value.every((id) => typeof id === "string" && id.trim() !== "")) {
    throw new FamilyParseError(`${label} 必须是非空字符串数组`, path);
  }
  return [...value];
}

function parseMarriages(value: unknown, n: number, path: string): string[][] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new FamilyParseError(`第 ${n} 世的 m 不是数组`, path);
  return value.map((row, idx) => asNonEmptyStringArray(row, `第 ${n} 世的 m[${idx}]`, path));
}

function parseChildTable(value: unknown, table: "c" | "a", n: number, path: string): Record<string, string[]> | undefined {
  if (value === undefined) return undefined;
  if (!isPlainRecord(value)) throw new FamilyParseError(`第 ${n} 世的 ${table} 不是表`, path);
  const out: Record<string, string[]> = {};
  for (const [parent, kids] of Object.entries(value)) {
    out[parent] = asNonEmptyStringArray(kids, `第 ${n} 世的 ${table}.${parent}`, path);
  }
  return out;
}

function parseMarriedOut(value: unknown, n: number, path: string): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  if (!isPlainRecord(value)) throw new FamilyParseError(`第 ${n} 世的 o 不是表`, path);
  const out: Record<string, string> = {};
  for (const [daughter, husband] of Object.entries(value)) {
    if (typeof husband !== "string" || husband.trim() === "") {
      throw new FamilyParseError(`第 ${n} 世的 o.${daughter} 必须是非空字符串`, path);
    }
    out[daughter] = husband;
  }
  return out;
}

/**
 * 解析 `[pdf]` 表。`strict`（写路径 / validate）拦下未知键与非法值；
 * `tolerant`（只读 / generate）忽略有问题的项，保证成品仍能出来。
 */
function parsePdfConfig(value: unknown, reject: boolean, path: string): PdfConfig | undefined {
  if (value === undefined) return undefined;
  if (!isPlainRecord(value)) {
    if (reject) throw new FamilyParseError("pdf 必须是一个表（[pdf]）", path);
    return undefined;
  }
  if (reject) rejectUnknownFields(value, KNOWN_FIELDS.pdf, "pdf（PDF 配置）", path);

  const out: PdfConfig = {};
  const readString = (key: "font" | "font_bold" | "seal" | "subtitle" | "colophon"): void => {
    const raw = value[key];
    if (raw === undefined) return;
    if (typeof raw !== "string") {
      if (reject) throw new FamilyParseError(`pdf.${key} 必须是字符串`, path);
      return;
    }
    const text = asString(raw);
    if (text !== undefined) out[key] = text;
  };
  for (const key of ["font", "font_bold", "seal", "subtitle", "colophon"] as const) {
    readString(key);
  }

  if (value.paper !== undefined) {
    if (value.paper === "A4" || value.paper === "B5") out.paper = value.paper;
    else if (reject) {
      throw new FamilyParseError(`pdf.paper 非法：${String(value.paper)}（只能是 A4 或 B5）`, path);
    }
  }
  if (value.font_size !== undefined) {
    if (value.font_size === "standard" || value.font_size === "large") out.font_size = value.font_size;
    else if (reject) {
      throw new FamilyParseError(
        `pdf.font_size 非法：${String(value.font_size)}（只能是 standard 或 large）`,
        path,
      );
    }
  }
  if (value.theme !== undefined) {
    if (value.theme === "print" || value.theme === "classic") out.theme = value.theme;
    else if (reject) {
      throw new FamilyParseError(`pdf.theme 非法：${String(value.theme)}（只能是 print 或 classic）`, path);
    }
  }
  return out;
}

/** 读 `family.toml`。形状不对就抛 `FamilyParseError`，不猜。`mode` 见 `ParseMode`。 */
export function parseFamily(path: string, mode: ParseMode = "strict"): Family {
  if (!existsSync(path)) throw new FamilyParseError("文件不存在", path);
  let raw: Record<string, unknown>;
  try {
    const parsed = parseToml(readFileSync(path, "utf8"));
    if (!isPlainRecord(parsed)) throw new Error("根节点不是表");
    raw = parsed;
  } catch (error) {
    throw new FamilyParseError(`TOML 解析失败：${(error as Error).message}`, path);
  }

  const reject = mode === "strict";
  if (reject) rejectUnknownFields(raw, KNOWN_FIELDS.family, "项目根", path);
  const name = asString(raw.name);
  if (!name) throw new FamilyParseError("缺少 name（项目名）", path);
  const g = raw.g;
  if (!Array.isArray(g) || g.length === 0) throw new FamilyParseError("缺少 [[g]]（世代）", path);

  return {
    name,
    title: asString(raw.title),
    version: asString(raw.version),
    template: asString(raw.template),
    pdf: parsePdfConfig(raw.pdf, reject, path),
    g: g.map((entry, i) => {
      if (!isPlainRecord(entry)) throw new FamilyParseError(`第 ${i + 1} 个 [[g]] 不是表`, path);
      const n = typeof entry.n === "number" ? entry.n : i + 1;
      if (reject) rejectUnknownFields(entry, KNOWN_FIELDS.generation, `第 ${n} 世`, path);
      const p = entry.p ?? [];
      if (!Array.isArray(p)) throw new FamilyParseError(`第 ${n} 世的 p 不是数组`, path);
      return {
        n,
        name: asString(entry.name),
        char: asString(entry.char),
        p: p.map((item) => {
          if (!isPlainRecord(item)) throw new FamilyParseError(`第 ${n} 世的人物项不是表`, path);
          const id = asString(item.id);
          const personName = asString(item.name);
          const sex = item.sex;
          if (!id) throw new FamilyParseError(`第 ${n} 世有人缺 id`, path);
          if (!personName) throw new FamilyParseError(`${id} 缺 name`, path);
          if (sex !== "m" && sex !== "f") throw new FamilyParseError(`${id} 的 sex 必须是 m 或 f`, path);
          if (reject) rejectUnknownFields(item, KNOWN_FIELDS.person, `${personName}（${id}）`, path);
          return {
            id,
            name: personName,
            sex,
            rank: asString(item.rank),
            zi: asString(item.zi),
            born: asString(item.born),
            died: asString(item.died),
            note: asString(item.note),
            photo: asString(item.photo),
          } satisfies Person;
        }),
        m: parseMarriages(entry.m, n, path),
        c: parseChildTable(entry.c, "c", n, path),
        a: parseChildTable(entry.a, "a", n, path),
        o: parseMarriedOut(entry.o, n, path),
      } satisfies Generation;
    }),
  };
}

// ── 序列化 ──────────────────────────────────────────────────────────────────

const quote = (s: string): string => JSON.stringify(s);

function inlinePerson(person: Person): string {
  const parts = [`id = ${quote(person.id)}`, `name = ${quote(person.name)}`, `sex = ${quote(person.sex)}`];
  for (const key of PERSON_FIELDS) {
    const value = person[key];
    if (value !== undefined) parts.push(`${key} = ${quote(value)}`);
  }
  return `  { ${parts.join(", ")} },`;
}

/** 关系表：`m` 是数组，`c`/`a`/`o` 是表。空表不写。 */
function serializeRelations(gen: Generation, out: string[]): void {
  if (gen.m && gen.m.length > 0) {
    out.push("m = [");
    for (const row of gen.m) out.push(`  [${row.map(quote).join(", ")}],`);
    out.push("]");
  }
  for (const table of ["c", "a"] as const) {
    const record = gen[table];
    if (!record || Object.keys(record).length === 0) continue;
    out.push(`${table} = {`);
    for (const [key, kids] of Object.entries(record)) {
      out.push(`  ${quote(key)} = [${kids.map(quote).join(", ")}],`);
    }
    out.push("}");
  }
  if (gen.o && Object.keys(gen.o).length > 0) {
    out.push("o = {");
    for (const [daughter, husband] of Object.entries(gen.o)) {
      out.push(`  ${quote(daughter)} = ${quote(husband)},`);
    }
    out.push("}");
  }
}

/** 写成 `family.toml` 文本。手写序列化是为了控制「一人一行」的版式。 */
export function serializeFamily(family: Family): string {
  const out: string[] = [`name = ${quote(family.name)}`];
  if (family.title !== undefined) out.push(`title = ${quote(family.title)}`);
  if (family.version !== undefined) out.push(`version = ${quote(family.version)}`);
  if (family.template !== undefined) out.push(`template = ${quote(family.template)}`);

  if (family.pdf !== undefined) {
    const pdf = family.pdf;
    out.push("", "[pdf]");
    for (const key of PDF_FIELDS) {
      const value = pdf[key];
      if (value === undefined) continue;
      out.push(`${key} = ${typeof value === "string" ? quote(value) : String(value)}`);
    }
  }

  for (const gen of family.g) {
    // 导航横幅：1500 行的文件里，帮人快速定位一世
    const men = gen.p.filter((p) => p.sex === "m").map((p) => p.name);
    const label = gen.name ?? `第${gen.n}世`;
    const heads = men.slice(0, 4).join(" ");
    out.push("", `# ══ ${label}${heads ? ` · ${heads}${men.length > 4 ? " …" : ""}` : ""}`);
    out.push("[[g]]", `n = ${gen.n}`);
    if (gen.name !== undefined) out.push(`name = ${quote(gen.name)}`);
    if (gen.char !== undefined) out.push(`char = ${quote(gen.char)}`);
    out.push("p = [");
    for (const person of gen.p) out.push(inlinePerson(person));
    out.push("]");
    serializeRelations(gen, out);
  }
  return out.join("\n") + "\n";
}

/** 原子写：临时文件 + `renameSync`，读方要么看到旧文件要么看到新文件，不会看到半个。 */
export function writeFamily(family: Family, path: string): void {
  const temp = join(dirname(path), `.${basename(path)}.${process.pid}.${Date.now()}.tmp`);
  try {
    writeFileSync(temp, serializeFamily(family), "utf8");
    renameSync(temp, path);
  } catch (error) {
    try {
      if (existsSync(temp)) rmSync(temp, { force: true });
    } catch {
      // 临时文件清理失败不掩盖原始错误
    }
    throw error;
  }
}

// ── 索引 ────────────────────────────────────────────────────────────────────

export type FamilyIndex = {
  /** id → 人 + 所属世代。 */
  person: Map<string, { person: Person; gen: Generation }>;
  /** 娶入的配氏。 */
  marriedIn: Set<string>;
  /** 外嫁的女儿。 */
  marriedOut: Set<string>;
  /** 孩子 id → 生父 id。 */
  fatherOf: Map<string, string>;
  /** 孩子 id → 在生父 `c` 条目里的位次（1 起，右为长）。 */
  birthOrderOf: Map<string, number>;
  /** 孩子 id → 嗣父 id 列表。 */
  adoptersOf: Map<string, string[]>;
};

export function indexFamily(family: Family): FamilyIndex {
  const person = new Map<string, { person: Person; gen: Generation }>();
  const marriedIn = new Set<string>();
  const marriedOut = new Set<string>();
  const fatherOf = new Map<string, string>();
  const birthOrderOf = new Map<string, number>();
  const adoptersOf = new Map<string, string[]>();

  for (const gen of family.g) {
    for (const p of gen.p) person.set(p.id, { person: p, gen });
    for (const row of gen.m ?? []) for (let i = 1; i < row.length; i++) marriedIn.add(row[i]!);
    for (const id of Object.keys(gen.o ?? {})) marriedOut.add(id);
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      kids.forEach((kid, i) => {
        if (fatherOf.has(kid)) return;
        fatherOf.set(kid, father);
        birthOrderOf.set(kid, i + 1);
      });
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) adoptersOf.set(kid, [...(adoptersOf.get(kid) ?? []), adopter]);
    }
  }
  return { person, marriedIn, marriedOut, fatherOf, birthOrderOf, adoptersOf };
}

// ── 校验 ────────────────────────────────────────────────────────────────────

export type FamilyIssue = { level: "error" | "warning"; message: string; id?: string };

/** 5 条规则：id 唯一且世代连续、引用存在、挂靠跨一代、该有父的要有父（warning）、一人一户。 */
export function validateFamily(family: Family): FamilyIssue[] {
  const issues: FamilyIssue[] = [];
  const err = (message: string, id?: string) => issues.push({ level: "error", message, id });
  const { person, marriedIn, marriedOut, fatherOf, adoptersOf } = indexFamily(family);
  const genOf = (id: string) => person.get(id)?.gen.n;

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

  const bioFather = new Map<string, string>();
  const householdOf = new Map<string, number>();

  for (const gen of family.g) {
    // 2 + 3. 引用存在与跨一代
    for (const row of gen.m ?? []) {
      if (row.length === 0) err(`第 ${gen.n} 世有一户婚配是空的`);
      if (new Set(row).size !== row.length) err(`同一户婚配里出现了同一个人：${row.join("、")}`, row[0]);
      for (const id of row) {
        if (!person.has(id)) err(`婚配引用了不存在的人：${id}`, id);
        else if (genOf(id) !== gen.n) err(`婚配的一方不在第 ${gen.n} 世：${id}`, id);
        const previous = householdOf.get(id);
        if (previous !== undefined) err(`${person.get(id)?.person.name ?? id} 出现在多户婚配里；多配应写在同一行`, id);
        householdOf.set(id, gen.n);
      }
    }
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      if (!person.has(father)) err(`子女栏的父亲不存在：${father}`, father);
      else if (genOf(father) !== gen.n) err(`子女栏的父亲不在第 ${gen.n} 世：${father}`, father);
      else if (person.get(father)?.person.sex !== "m") err(`子女栏的父亲不是男性：${father}`, father);
      if (new Set(kids).size !== kids.length) err(`${father} 的子女栏里有重复`, father);
      for (const kid of kids) {
        if (!person.has(kid)) {
          err(`子女不存在：${kid}`, kid);
          continue;
        }
        if (genOf(kid) !== gen.n + 1) err(`${kid} 应为第 ${gen.n + 1} 世，实际第 ${genOf(kid)} 世`, kid);
        const previous = bioFather.get(kid);
        if (previous !== undefined && previous !== father) err(`${kid} 有多个生父：${previous}、${father}`, kid);
        else bioFather.set(kid, father);
      }
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      if (!person.has(adopter)) err(`出嗣栏的嗣父不存在：${adopter}`, adopter);
      else if (genOf(adopter) !== gen.n) err(`出嗣栏的嗣父不在第 ${gen.n} 世：${adopter}`, adopter);
      if (new Set(kids).size !== kids.length) err(`${adopter} 的出嗣栏里有重复`, adopter);
      for (const kid of kids) {
        if (!person.has(kid)) err(`嗣子不存在：${kid}`, kid);
        else if (genOf(kid) !== gen.n + 1) err(`嗣子 ${kid} 应为第 ${gen.n + 1} 世`, kid);
      }
    }
    for (const daughter of Object.keys(gen.o ?? {})) {
      if (!person.has(daughter)) err(`外嫁引用了不存在的人：${daughter}`, daughter);
      else if (genOf(daughter) !== gen.n) err(`外嫁记录不在第 ${gen.n} 世：${daughter}`, daughter);
    }
  }

  // 4. 父链：缺父是真实谱常见的转录空白，只报 warning，不拦 generate
  for (const gen of family.g) {
    if (gen.n === 1) continue;
    for (const p of gen.p) {
      if (marriedIn.has(p.id) || marriedOut.has(p.id)) continue;
      if (fatherOf.has(p.id) || adoptersOf.has(p.id)) continue;
      issues.push({ level: "warning", message: `第 ${gen.n} 世 ${p.name} 没有父（不在任何 c 或 a 里）`, id: p.id });
    }
  }

  return issues;
}

/** 统计，给 CLI 与报告用。 */
export function familyStats(family: Family) {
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
  const people = family.g.reduce((n, gen) => n + gen.p.length, 0);
  return { generations: family.g.length, people, households, wives, children, adopted, marriedOut };
}

/** 世代显示名：名字本身已是「第X世」就单独用，否则前缀数字序数。 */
export function generationLabel(number: number, name?: string | null): string {
  const trimmed = (name ?? "").trim();
  const ordinal = `第${number}世`;
  if (!trimmed) return ordinal;
  return /^第.+世$/.test(trimmed) ? trimmed : `${ordinal} · ${trimmed}`;
}
