/**
 * 项目装载：单文件 `family.toml`。
 *
 * 这是一处入口，CLI 与维护台都从这里取数据。旧布局（世代目录 × persons.toml）
 * 仍由 `parseProject` 直读，但只在没有 `family.toml` 时走；两边都有时 family.toml 优先。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseFamily, validateFamily, familyStats, type Family, type FamilyIssue } from "./family";
import { familyToProjectData } from "./family-to-project";
import type { ProjectData } from "./types";

/** `family.toml` 的固定文件名（项目根下）。 */
export const FAMILY_FILE = "family.toml";

/** 项目是否已是单文件布局。 */
export function hasFamilyFile(projectDir: string): boolean {
  return existsSync(join(projectDir, FAMILY_FILE));
}

/** 读单文件项目。目录里没有 `family.toml` 就抛错，并提示怎么迁。 */
export function loadFamily(projectDir: string): Family {
  const path = join(projectDir, FAMILY_FILE);
  if (!existsSync(path)) {
    throw new Error(
      `${projectDir} 里没有 ${FAMILY_FILE}。旧布局请先转换：bun run packages/core/scripts/to-family.ts ${projectDir} --write`,
    );
  }
  return parseFamily(path);
}

export type LoadedProject = {
  family: Family;
  issues: FamilyIssue[];
  stats: ReturnType<typeof familyStats>;
  /** 旧内存形状，给还没改成直接吃 `Family` 的调用方用。 */
  projectData: ProjectData;
};

/** 一次装载：模型 + 校验 + 统计 + 兼容形状。 */
export function loadProject(projectDir: string): LoadedProject {
  const family = loadFamily(projectDir);
  return {
    family,
    issues: validateFamily(family),
    stats: familyStats(family),
    projectData: familyToProjectData(family, projectDir),
  };
}
