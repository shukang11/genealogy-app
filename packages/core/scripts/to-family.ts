/**
 * 转换 CLI：旧落盘 → `family.toml`。
 *
 *   bun run packages/core/scripts/to-family.ts <projectDir>           只报账
 *   bun run packages/core/scripts/to-family.ts <projectDir> --write   写 family.toml
 *
 * 逻辑在 `packages/core/src/legacy-to-family.ts`（有等价测试），这里只管报账与开关。
 * 已有 `family.toml` 时拒绝覆盖，除非加 `--force`。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseProject } from "../src/parser";
import { serializeFamily, validateFamily, writeFamily } from "../src/family";
import { toFamily } from "../src/legacy-to-family";

function main(): void {
  const projectDir = process.argv[2];
  const write = process.argv.includes("--write");
  const force = process.argv.includes("--force");
  if (!projectDir || projectDir.startsWith("--")) {
    console.error("用法: bun run packages/core/scripts/to-family.ts <projectDir> [--write] [--force]");
    process.exit(2);
  }
  if (!existsSync(projectDir)) {
    console.error(`项目目录不存在: ${projectDir}`);
    process.exit(2);
  }

  const data = parseProject(projectDir);
  const { family, report } = toFamily(data, data.genealogyConfig.project.name);

  const issues = validateFamily(family);
  const errors = issues.filter((i) => i.level === "error");

  console.log(`项目: ${projectDir}`);
  console.log("旧模型:", report.before);
  console.log("新格式:", report.after);
  if (Object.keys(report.mergedIntoNote).length > 0) {
    console.log("并入 note 的旧字段:", report.mergedIntoNote);
  }
  if (Object.keys(report.dropped).length > 0) {
    console.log("⚠ 丢弃的旧字段:", report.dropped);
  }
  if (report.droppedLinks > 0) {
    console.log(`⚠ 丢弃的单元/挂靠: ${report.droppedLinks}（既无本族一方也无外族丈夫）`);
  }
  console.log(`校验: ${errors.length} 错 / ${issues.length - errors.length} 警告`);
  for (const issue of issues.slice(0, 10)) console.log(`  [${issue.level}] ${issue.message}`);
  if (issues.length > 10) console.log(`  …另 ${issues.length - 10} 条`);

  const target = join(projectDir, "family.toml");
  if (!write) {
    console.log(`\n（未指定 --write：未写盘。目标: ${target}）`);
    return;
  }
  if (existsSync(target) && !force) {
    console.error(`\n${target} 已存在。要覆盖加 --force。`);
    process.exit(1);
  }
  writeFamily(family, target);
  console.log(`\n已写: ${target}（${serializeFamily(family).split("\n").length} 行）`);
}

main();
