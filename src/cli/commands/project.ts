/**
 * 项目命令：`init` / `validate` / `generate` / `stats`。
 *
 * validate 是门、generate 是笔：校验 error 只提示不拦，转录空白不该让成品生不出来。
 */
import { resolve } from "node:path";
import {
  HtmlOutputPlugin,
  PdfOutputPlugin,
  createProject,
  familyStats,
  hasFamilyFile,
  validateFamily,
  validatePhotos,
  type FamilyIssue,
  type OutputPlugin,
  type PdfCliOptions,
} from "../../core";
import { templateRenderer } from "../../renderer";
import { messageOf, processContext, readFamily, text, type Args, type CommandContext } from "../io";

/** 建项目：一个目录 + 一个 `family.toml`（含第一世）。 */
export function runInit(args: Args, ctx: CommandContext = processContext()): number {
  const name = (text(args.name) ?? "").trim();
  if (!name) {
    ctx.error("错误: 项目名称不能为空");
    return 1;
  }
  const projectDir = resolve(ctx.cwd, name);
  if (hasFamilyFile(projectDir)) {
    ctx.error(`错误: 目录 '${name}' 已是族谱项目`);
    return 1;
  }
  const title = text(args.description) ?? name;
  if (!createProject(projectDir, { name, title })) {
    ctx.error(`错误: 项目 '${name}' 创建失败`);
    return 1;
  }
  ctx.log(`✔ 项目 '${name}' 已创建   ${projectDir}`);
  ctx.log("下一步:");
  ctx.log(`  cd ${name}`);
  ctx.log("  genealogy add <姓名> --father <父 id>   # 关系推出世代，断代才用 --gen");
  ctx.log("  genealogy validate && genealogy generate");
  return 0;
}

/** 校验：5 条结构规则 + 照片缺档；只有 error 给非零退出码。 */
export function runValidate(ctx: CommandContext = processContext()): number {
  const family = readFamily(ctx);
  if (!family) return 1;
  let issues: FamilyIssue[];
  try {
    issues = [...validateFamily(family), ...validatePhotos(family, ctx.cwd)];
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return 1;
  }

  if (issues.length === 0) {
    const stats = familyStats(family);
    ctx.log(`✔ 校验通过：${stats.generations} 世，${stats.people} 人`);
    return 0;
  }
  for (const issue of issues) {
    ctx.log(`${issue.level === "error" ? "✘" : "⚠"} ${issue.message}${issue.id ? ` (${issue.id})` : ""}`);
  }
  const errors = issues.filter((issue) => issue.level === "error").length;
  ctx.log("");
  ctx.log(`Summary: ${errors} error(s), ${issues.length - errors} warning(s)`);
  return errors > 0 ? 1 : 0;
}

/** 生成成品：HTML 一定出，PDF 用 `--pdf`。 */
export async function runGenerate(args: Args, ctx: CommandContext = processContext()): Promise<number> {
  const paperArg = text(args.paper);
  if (paperArg !== undefined && paperArg !== "A4" && paperArg !== "B5") {
    ctx.error(`错误: --paper 仅支持 A4 或 B5，收到 '${paperArg}'`);
    return 1;
  }
  const themeArg = text(args.theme);
  if (themeArg !== undefined && themeArg !== "print" && themeArg !== "classic") {
    ctx.error(`错误: --theme 仅支持 print 或 classic，收到 '${themeArg}'`);
    return 1;
  }
  const family = readFamily(ctx, "tolerant");
  if (!family) return 1;

  const errors = validateFamily(family).filter((issue) => issue.level === "error");
  if (errors.length > 0) ctx.error(`⚠ 校验有 ${errors.length} 条 error，仍继续生成（先跑 genealogy validate 看清单）`);

  const template = "fused";
  const requested = text(args.template) ?? family.template;
  if (requested !== undefined && requested !== "fused") {
    ctx.log(`提示: 模板 '${requested}' 已下线，导出页统一为融合版世代名录；-t 只保留兼容，不再切换模板。`);
  }
  const outputDir = resolve(ctx.cwd, text(args.output) ?? "output");
  const cliPdfOptions: PdfCliOptions = {};
  const fontArg = text(args.font);
  if (fontArg !== undefined) cliPdfOptions.font = fontArg;
  if (paperArg !== undefined) cliPdfOptions.paper = paperArg;
  if (themeArg !== undefined) cliPdfOptions.theme = themeArg;

  const plugins: OutputPlugin[] = [new HtmlOutputPlugin(templateRenderer, template, ctx.cwd)];
  if (args.pdf === true) plugins.push(new PdfOutputPlugin(templateRenderer, ctx.cwd, cliPdfOptions));

  try {
    const written: string[] = [];
    for (const plugin of plugins) {
      const { files } = await plugin.generate(family, { outputDir });
      written.push(...files.map((file) => file.path));
    }
    ctx.log("✔ 已生成融合版世代名录");
    ctx.log(`输出目录: ${outputDir}`);
    for (const file of written) ctx.log(`  - ${file}`);
    return 0;
  } catch (error) {
    ctx.error(`错误: ${messageOf(error)}`);
    return 1;
  }
}

/** 统计：规模、婚配、关系数与世代分布。 */
export function runStats(ctx: CommandContext = processContext()): number {
  const family = readFamily(ctx, "tolerant");
  if (!family) return 1;
  const stats = familyStats(family);
  const relationships = stats.wives + stats.children + stats.adopted + stats.marriedOut;

  ctx.log("项目统计信息");
  ctx.log("==============================");
  ctx.log("");
  ctx.log(`项目名称: ${family.name}`);
  if (family.title) ctx.log(`谱题: ${family.title}`);
  if (family.version) ctx.log(`数据版本: ${family.version}`);
  ctx.log("");
  ctx.log(`世代数量: ${stats.generations}`);
  ctx.log(`人物数量: ${stats.people}`);
  ctx.log(`婚配户数: ${stats.households}`);
  ctx.log(`关系数量: ${relationships}`);
  ctx.log("");
  ctx.log("世代分布:");
  for (const gen of family.g) ctx.log(`  世代 ${gen.n}: ${gen.p.length} 人 (${gen.name ?? `第${gen.n}世`})`);
  return 0;
}
