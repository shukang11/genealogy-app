/**
 * 迁移 CLI 包装：把旧格式（`[[relationships]]`）的项目改成婚配单元模型。
 *
 * 逻辑在 `packages/core/src/migrate-unions.ts`（有测试），这里只管报账与开关。
 *
 *   bun run packages/core/scripts/migrate-unions.ts <projectDir> --dry-run   只报账，不写盘
 *   bun run packages/core/scripts/migrate-unions.ts <projectDir> --write     先备份再写
 */
import { existsSync } from "node:fs";
import { hasLegacyRelationships, migrateProject, writeMigratedProject } from "../src/migrate-unions";

function main(): void {
  const projectDir = process.argv[2];
  const write = process.argv.includes("--write");
  const dryRun = process.argv.includes("--dry-run");

  if (!projectDir || projectDir.startsWith("--")) {
    console.error("用法: bun run packages/core/scripts/migrate-unions.ts <projectDir> (--dry-run | --write)");
    process.exit(2);
  }
  if (!existsSync(projectDir)) {
    console.error(`项目目录不存在: ${projectDir}`);
    process.exit(2);
  }

  console.log(`项目: ${projectDir}`);
  if (!hasLegacyRelationships(projectDir)) {
    console.log("已是单元模型，无需迁移（幂等跳过）。");
    return;
  }

  const migrated = migrateProject(projectDir);
  const { report } = migrated;

  console.log("\n── 对账 ──");
  console.log("旧关系边:", report.dropped);
  console.log("新单元:", report.created.unions);
  console.log("新子女挂靠:", report.created.childLinks);
  console.log(`丢弃的注释: ${report.droppedComments.length} 条（全部为 # daughter-of，对应的人本就有父边）`);

  if (report.assumed.unknownMother.length > 0) {
    console.log(`\n母氏未注明、暂挂元配的孩子: ${report.assumed.unknownMother.length}`);
    for (const item of report.assumed.unknownMother.slice(0, 10)) {
      console.log(`  ${item.child} ← ${item.father}（${item.spouses} 位配氏）`);
    }
    if (report.assumed.unknownMother.length > 10) console.log("  …（完整清单见报告 JSON）");
  }

  if (report.assumed.adoptionMismatch.length > 0) {
    console.log("\n⚠ 出嗣生父与已有父边不一致:");
    for (const line of report.assumed.adoptionMismatch) console.log(`  ${line}`);
  }

  if (report.assumed.fatherless.length > 0) {
    const byGen = new Map<number, number>();
    for (const p of report.assumed.fatherless) byGen.set(p.generation, (byGen.get(p.generation) ?? 0) + 1);
    console.log(`\n迁移后无父的非第一世人（校验会报红，待复核）: ${report.assumed.fatherless.length}`);
    console.log(
      "  按世代:",
      [...byGen.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([g, n]) => `第${g}世 ${n}`)
        .join("，"),
    );
  }

  if (!write || dryRun) {
    console.log("\n（未指定 --write：未写盘）");
    return;
  }

  const { backupDir, reportPath } = writeMigratedProject(projectDir, migrated);
  console.log(`\n备份: ${backupDir}`);
  console.log(`报告: ${reportPath}`);
  console.log("已重写各世代 persons.toml。");
}

main();
