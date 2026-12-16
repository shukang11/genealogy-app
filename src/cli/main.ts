#!/usr/bin/env bun

/**
 * Genealogy CLI — 入口。
 *
 * cac 只负责解析参数；命令本体是 `commands/*` 的纯 TS 函数，这里只做
 * 「注册 → 分派 → 退出码」。世代不是命令的主语：`add` / `edit` 从关系推出。
 */
import cac, { type CAC } from "cac";
import { TOOL_VERSION } from "../core";
import { runAdd, runEdit, runFind, runRemove, runShow } from "./commands/people";
import { runGenerate, runInit, runStats, runValidate } from "./commands/project";
import { processContext, type Args, type CommandContext } from "./io";

export type CommandMatch = { command: string; args: Args };

/** 注册全部命令；`onMatch` 收 (命令名, 参数)，参数已由 cac 归一（`--adopt-father` → `adoptFather`）。 */
export function createCli(onMatch?: (match: CommandMatch) => void): CAC {
  const cli = cac("genealogy");
  const on = (command: string, args: Args) => onMatch?.({ command, args });
  cli.version(TOOL_VERSION, "-v, --version");

  cli
    .command("init <name>", "新建项目（一个 family.toml）")
    .option("-d, --description <text>", "封面谱题，缺省用项目名")
    .action((name: string, options: Args) => on("init", { name, ...options }));

  cli
    .command("add <name>", "加人：世代由 --father / --spouse 推出")
    .option("--father <id>", "父亲 id：自动父世 + 1，并挂进父的 c")
    .option("--spouse <id>", "配偶 id：自动同世并挂 m")
    .option("--adopt-father <id>", "嗣父 id：挂 a")
    .option("--gen <n>", "断代锚点：只在无父/无配/无嗣父时生效")
    .option("--sex <m|f>", "性别；缺省取配偶反向性别，否则 m")
    .option("--rank <text>", "排行原话")
    .option("--zi <text>", "字")
    .option("--born <text>", "生")
    .option("--died <text>", "卒")
    .option("--note <text>", "备注")
    .option("--photo <path>", "照片（相对项目根）")
    .option("--married-out <name>", "外嫁去向")
    .action((name: string, options: Args) => on("add", { name, ...options }));

  cli
    .command("edit <id>", "改人：字段、父、排行、配偶、嗣父、外嫁")
    .option("--name <text>", "姓名")
    .option("--sex <m|f>", "性别")
    .option("--rank <text>", "排行（空串清空）")
    .option("--zi <text>", "字（空串清空）")
    .option("--born <text>", "生（空串清空）")
    .option("--died <text>", "卒（空串清空）")
    .option("--note <text>", "备注（空串清空）")
    .option("--photo <path>", "照片（空串清空）")
    .option("--father <id>", "改父：重算世代、迁世并更新 c（空串清父）")
    .option("--adopt-father <id>", "嗣父（空串清空）")
    .option("--order <n>", "同辈调序，1 起")
    .option("--add-spouse <name-or-id>", "挂配偶；不是 id 就同世新建反向性别")
    .option("--remove-spouse <id>", "解除与某人的婚配")
    .option("--married-out <name>", "外嫁（空串清空）")
    .action((id: string, options: Args) => on("edit", { id, ...options }));

  cli
    .command("rm <id>", "删人并清掉全部引用")
    .option("-f, --force", "有子女 / 嗣子时也删")
    .action((id: string, options: Args) => on("rm", { id, ...options }));

  cli
    .command("find <query>", "按姓名 / 字号 / id / 备注模糊检索")
    .action((query: string) => on("find", { query }));

  cli
    .command("show <id>", "族人详情与直系关系")
    .action((id: string) => on("show", { id }));

  cli.command("validate", "校验 family.toml（5 条规则 + 照片缺档）").action(() => on("validate", {}));

  cli
    .command("generate", "生成成品（HTML，--pdf 加 PDF）")
    .option("-t, --template <name>", "已并入融合版世代名录；传值只温和提示")
    .option("-o, --output <dir>", "输出目录，缺省 output")
    .option("-p, --pdf", "同时生成 PDF")
    .option("--font <path>", "PDF 字体文件（覆盖 [pdf] font）")
    .option("--paper <A4|B5>", "PDF 纸张：A4 或 B5")
    .option("--theme <classic|print>", "PDF 配色：classic（朱墨典籍，默认）或 print（黑白打印）")
    .action((options: Args) => on("generate", { ...options }));

  cli.command("stats", "项目统计").action(() => on("stats", {}));

  cli.help();
  return cli;
}

/** 执行一条已匹配的命令，返回进程退出码。 */
export async function runCommand(match: CommandMatch, ctx: CommandContext = processContext()): Promise<number> {
  switch (match.command) {
    case "init":
      return runInit(match.args, ctx);
    case "add":
      return runAdd(match.args, ctx);
    case "edit":
      return runEdit(match.args, ctx);
    case "rm":
      return runRemove(match.args, ctx);
    case "find":
      return runFind(match.args, ctx);
    case "show":
      return runShow(match.args, ctx);
    case "validate":
      return runValidate(ctx);
    case "generate":
      return runGenerate(match.args, ctx);
    case "stats":
      return runStats(ctx);
    default:
      ctx.error(`未知命令：${match.command}`);
      return 1;
  }
}

if (import.meta.main) {
  const matched: CommandMatch[] = [];
  createCli((match) => matched.push(match)).parse(process.argv);
  const ctx = processContext(process.cwd());
  for (const match of matched) process.exitCode = await runCommand(match, ctx);
}
