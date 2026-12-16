/** CLI 命令共用的 IO 外壳：上下文、参数取值、读 → 改 → 原子写。 */
import { hasFamilyFile, loadFamily, saveFamily, validateFamily, type Family, type ParseMode } from "../core";

export type CommandContext = {
  /** 工作目录：`family.toml` 所在的项目根。 */
  cwd: string;
  log: (message?: string) => void;
  error: (message?: string) => void;
};

/** 默认上下文：绑定进程工作目录与 stdout/stderr（测试用假 log/error 替换）。 */
export function processContext(cwd = process.cwd()): CommandContext {
  return { cwd, log: (message = "") => console.log(message), error: (message = "") => console.error(message) };
}

/** cac 的原始参数。命令自己取值，所以每个命令都能直接单测。 */
export type Args = Record<string, unknown>;

/** 有值就取串；缺失与空串都当没传（加人用）。 */
export const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);

/** 保留空串（改人用：`--rank ""` 表示清空这个字段）。cac 会把空串与纯空白解析成 `0`，这里翻回来。 */
export const raw = (v: unknown): string | undefined => {
  if (typeof v === "string") return v;
  if (typeof v === "number") return v === 0 ? "" : String(v);
  return undefined;
};

/** 数字参数：`--gen 3` / `--order 2`；缺失或非数字返回 undefined。 */
export const number = (v: unknown): number | undefined => {
  if (v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export const flag = (v: unknown): boolean => v === true;

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** 读项目；失败时打错误并返回 undefined。
 *
 * `mode` 默认 `strict`：任何调用方忘了传都是安全的那一侧（写路径不会无声丢字段）。
 * 只读命令显式传 `"tolerant"`，这样才能在文件里有个多余字段时仍然出成品。
 */
export function readFamily(ctx: CommandContext, mode: ParseMode = "strict"): Family | undefined {
  if (!hasFamilyFile(ctx.cwd)) {
    ctx.error(`错误: ${ctx.cwd} 里没有 family.toml。族谱项目就是一个 family.toml，用 "genealogy init <name>" 新建一个。`);
    return undefined;
  }
  try {
    return loadFamily(ctx.cwd, mode);
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return undefined;
  }
}

/** 写盘前不变量守卫：若原数据无 error，则新数据也不得引入任何 error。 */
export function assertNoIntroducedErrors(before: Family, after: Family): void {
  const hadErrors = validateFamily(before).some((issue) => issue.level === "error");
  if (hadErrors) return;
  const introduced = validateFamily(after).filter((issue) => issue.level === "error");
  if (introduced.length > 0) {
    throw new Error(`内部不变量被破坏，已中止落盘：${introduced.map((i) => i.message).join("；")}`);
  }
}

/** 读 → 改 → 校验不变量 → 原子写；任一环节抛错都变成退出码 1 的提示。成功返回新模型。 */
export function mutate(ctx: CommandContext, action: (family: Family) => Family): Family | undefined {
  const family = readFamily(ctx);
  if (!family) return undefined;
  try {
    const next = action(family);
    assertNoIntroducedErrors(family, next);
    saveFamily(next, ctx.cwd);
    return next;
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return undefined;
  }
}
