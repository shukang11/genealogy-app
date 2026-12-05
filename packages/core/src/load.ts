/**
 * 项目装载：一个项目 = 一个 `family.toml`。CLI 与维护台都从这里取数据。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseFamily, validateFamily, familyStats, type Family, type FamilyIssue } from "./family";
import { templateDataFromFamily } from "./family-to-template";
import type { TemplateData } from "./types";

/** `family.toml` 的固定文件名（项目根下）。 */
export const FAMILY_FILE = "family.toml";

/** 项目是否已是单文件布局。 */
export function hasFamilyFile(projectDir: string): boolean {
  return existsSync(join(projectDir, FAMILY_FILE));
}

/** 读单文件项目。目录里没有 `family.toml` 就抛错并说明怎么办。 */
export function loadFamily(projectDir: string): Family {
  const path = join(projectDir, FAMILY_FILE);
  if (!existsSync(path)) {
    throw new Error(`${projectDir} 里没有 ${FAMILY_FILE}。族谱项目就是一个 family.toml，用 "genealogy init" 建一个。`);
  }
  return parseFamily(path);
}

export type LoadedProject = {
  family: Family;
  issues: FamilyIssue[];
  stats: ReturnType<typeof familyStats>;
};

/** 一次装载：模型 + 5 条校验 + 统计。 */
export function loadProject(projectDir: string): LoadedProject {
  const family = loadFamily(projectDir);
  return { family, issues: validateFamily(family), stats: familyStats(family) };
}

/** 渲染上下文（页面、HTML、PDF 都吃这一份）。 */
export function loadTemplateData(projectDir: string): TemplateData {
  return templateDataFromFamily(loadFamily(projectDir));
}

/** 5 条校验结果。 */
export function loadIssues(projectDir: string): FamilyIssue[] {
  return validateFamily(loadFamily(projectDir));
}
