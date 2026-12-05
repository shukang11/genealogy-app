/**
 * 项目生命周期：建项目、改元信息、删项目。单文件布局下都是「改文件头」的量级。
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { loadFamily, FAMILY_FILE } from "./load";
import { writeFamily, type Family } from "./family";
import { TOOL_VERSION } from "./version";

export type ProjectMetadata = {
  name: string;
  title?: string;
  version?: string;
  generations: number;
  persons: number;
};

/** 建空项目：一个 `family.toml`，含第一世（始祖）的空人物表。已存在则返回 false。 */
export function createFamilyProject(projectDir: string, meta: { name: string; title?: string }): boolean {
  mkdirSync(projectDir, { recursive: true });
  const target = join(projectDir, FAMILY_FILE);
  if (existsSync(target)) return false;
  const family: Family = { name: meta.name, title: meta.title, version: TOOL_VERSION, g: [{ n: 1, name: "始祖", p: [] }] };
  writeFamily(family, target);
  return true;
}

/** 改项目文件头（name / title）。 */
export function updateFamilyMetadata(projectDir: string, patch: { name?: string; title?: string }): boolean {
  if (!existsSync(join(projectDir, FAMILY_FILE))) return false;
  const family = loadFamily(projectDir);
  if (patch.name !== undefined && patch.name.trim() !== "") family.name = patch.name.trim();
  if (patch.title !== undefined) {
    if (patch.title.trim() === "") delete family.title;
    else family.title = patch.title.trim();
  }
  writeFamily(family, join(projectDir, FAMILY_FILE));
  return true;
}

/** 读项目文件头 + 规模。 */
export function readFamilyMetadata(projectDir: string): ProjectMetadata {
  const family = loadFamily(projectDir);
  return {
    name: family.name,
    title: family.title,
    version: family.version,
    generations: family.g.length,
    persons: family.g.reduce((n, g) => n + g.p.length, 0),
  };
}

/** 删项目目录。不是项目目录时返回 false。 */
export function deleteFamilyProject(projectDir: string): boolean {
  if (!existsSync(projectDir)) return false;
  if (!readdirSync(projectDir).includes(FAMILY_FILE)) return false;
  rmSync(projectDir, { recursive: true, force: true });
  return true;
}
