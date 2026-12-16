/**
 * 族人命令：`add` / `edit` / `rm` / `find` / `show`。
 *
 * 都是 `(args, ctx) => 退出码` 的纯 TS 函数；世代由关系推出（有父按父 + 1、
 * 有配按配同世），语义在 `core/edit.ts`。
 */
import {
  addPerson,
  editPerson,
  saveFamily,
  personDetail,
  removePerson,
  searchPersons,
  type AddOptions,
  type EditOptions,
  type Kin,
  type PersonDetail,
  type Sex,
} from "../../core";
import {
  assertNoIntroducedErrors,
  flag,
  messageOf,
  mutate,
  number,
  processContext,
  raw,
  readFamily,
  text,
  type Args,
  type CommandContext,
} from "../io";

const genLabel = (n: number): string => `第${n}世`;

/** `名字（id）`，关系行统一用这个写法。 */
const kinText = (kin: Kin): string => `${kin.name}（${kin.id}）`;

const listText = (kins: Kin[]): string => kins.map(kinText).join("、");

/** `--sex` 只收 m / f；其他值明确报错，不猜。 */
function sexOf(value: unknown): Sex | undefined {
  if (value === undefined || value === "") return undefined;
  if (value === "m" || value === "f") return value;
  throw new Error(`--sex 只能是 m 或 f，收到: ${String(value)}`);
}

/** 加人参数：`--father` / `--spouse` / `--adopt-father` / `--gen` + 展示字段。 */
export function addOptions(args: Args): AddOptions {
  return {
    name: text(args.name) ?? "",
    sex: sexOf(args.sex),
    father: text(args.father),
    spouse: text(args.spouse),
    adoptFather: text(args.adoptFather),
    gen: number(args.gen),
    rank: text(args.rank),
    zi: text(args.zi),
    born: text(args.born),
    died: text(args.died),
    note: text(args.note),
    photo: text(args.photo),
    marriedOut: text(args.marriedOut),
  };
}

/** 改人参数：字段用 `raw` 保留空串（空串＝清空），关系用 id / 空串。 */
export function editOptions(args: Args): EditOptions {
  return {
    name: raw(args.name),
    sex: sexOf(args.sex),
    rank: raw(args.rank),
    zi: raw(args.zi),
    born: raw(args.born),
    died: raw(args.died),
    note: raw(args.note),
    photo: raw(args.photo),
    marriedOut: raw(args.marriedOut),
    father: raw(args.father),
    adoptFather: raw(args.adoptFather),
    order: number(args.order),
    addSpouse: raw(args.addSpouse),
    removeSpouse: raw(args.removeSpouse),
  };
}

/** 加一个人：世代与婚配从关系推出，目标世不存在就自动补齐世桶。 */
export function runAdd(args: Args, ctx: CommandContext = processContext()): number {
  const family = readFamily(ctx);
  if (!family) return 1;
  try {
    const { family: next, id } = addPerson(family, addOptions(args));
    assertNoIntroducedErrors(family, next);
    saveFamily(next, ctx.cwd);
    const detail = personDetail(next, id);
    ctx.log(`✔ 已加入 ${detail.person.name}（${id} · ${genLabel(detail.generation)}）`);
    if (detail.father) ctx.log(`  父: ${kinText(detail.father)}`);
    if (detail.spouses.length > 0) ctx.log(`  配: ${listText(detail.spouses)}`);
    if (detail.adopters.length > 0) ctx.log(`  嗣父: ${listText(detail.adopters)}`);
    if (detail.marriedOut) ctx.log(`  外嫁: ${detail.marriedOut}`);
    return 0;
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return 1;
  }
}

/** 改一个人：字段、父（连带迁世并重挂 `c`）、排行、配偶、嗣父、外嫁。 */
export function runEdit(args: Args, ctx: CommandContext = processContext()): number {
  const id = text(args.id);
  if (!id) return fail(ctx, "edit 需要族人 id");
  if (!mutate(ctx, (family) => editPerson(family, id, editOptions(args)))) return 1;
  ctx.log(`✔ 已更新 ${id}`);
  return 0;
}

/** 删一个人并清掉 `m`/`c`/`a`/`o` 里的全部引用；有子女 / 嗣子时默认拦住。 */
export function runRemove(args: Args, ctx: CommandContext = processContext()): number {
  const id = text(args.id);
  if (!id) return fail(ctx, "rm 需要族人 id");
  const force = flag(args.force);
  if (!mutate(ctx, (family) => removePerson(family, id, { force }))) return 1;
  ctx.log(`✔ 已删除 ${id}${force ? "（引用已一并清掉）" : ""}`);
  return 0;
}

/** 模糊检索：姓名 / 字号 / id / 备注，一行一人。 */
export function runFind(args: Args, ctx: CommandContext = processContext()): number {
  const family = readFamily(ctx, "tolerant");
  if (!family) return 1;
  const query = text(args.query);
  if (!query) return fail(ctx, "find 需要检索词");
  const hits = searchPersons(family, query);
  if (hits.length === 0) {
    ctx.log(`没有匹配「${query}」的族人`);
    return 0;
  }
  for (const hit of hits) {
    const parts = [hit.id, hit.name, genLabel(hit.generation)];
    if (hit.rank) parts.push(hit.rank);
    if (hit.zi) parts.push(`字${hit.zi}`);
    ctx.log(parts.join(" · "));
  }
  ctx.log(`共 ${hits.length} 人`);
  return 0;
}

/** 详情行：一个人 + 直系关系。 */
export function detailLines(detail: PersonDetail): string[] {
  const { person } = detail;
  const lines = [`${person.name}  ${person.id}`, `  世次: ${genLabel(detail.generation)}`, `  性别: ${person.sex === "m" ? "男" : "女"}`];
  if (person.rank) lines.push(`  排行: ${person.rank}`);
  if (person.zi) lines.push(`  字: ${person.zi}`);
  if (person.born) lines.push(`  生: ${person.born}`);
  if (person.died) lines.push(`  卒: ${person.died}`);
  if (person.note) lines.push(`  备注: ${person.note}`);
  if (person.photo) lines.push(`  照片: ${person.photo}`);
  if (detail.father) lines.push(`  父: ${kinText(detail.father)}`);
  if (detail.spouses.length > 0) lines.push(`  配: ${listText(detail.spouses)}`);
  if (detail.children.length > 0) lines.push(`  子女: ${listText(detail.children)}`);
  if (detail.adopters.length > 0) lines.push(`  嗣父: ${listText(detail.adopters)}`);
  if (detail.adoptedChildren.length > 0) lines.push(`  嗣子: ${listText(detail.adoptedChildren)}`);
  if (detail.marriedOut) lines.push(`  外嫁: ${detail.marriedOut}`);
  return lines;
}

/** 输出族人详情；找不到就报错。 */
export function runShow(args: Args, ctx: CommandContext = processContext()): number {
  const id = text(args.id);
  if (!id) return fail(ctx, "show 需要族人 id");
  const family = readFamily(ctx, "tolerant");
  if (!family) return 1;
  try {
    for (const line of detailLines(personDetail(family, id))) ctx.log(line);
    return 0;
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return 1;
  }
}

/** 参数缺失的统一出口。 */
function fail(ctx: CommandContext, message: string): number {
  ctx.error(`错误: ${message}`);
  return 1;
}
