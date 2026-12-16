/**
 * 项目读写入口：一个项目 = 一个 `family.toml` + 可选的 `resources/` 照片目录。
 *
 * 这里只管「文件 ↔ `Family`」与工具版本；数据格式与校验在 `family.ts`，
 * 编辑动作在 `edit.ts`。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import {
  parseFamily,
  writeFamily,
  type Family,
  type FamilyIssue,
  type ParseMode,
  type PdfConfig,
} from "./family";

export type { PdfConfig };

/** 项目资源路径：绝对路径原样用，相对路径按项目根解析。 */
export function resolveProjectFilePath(projectDir: string, reference: string): string {
  return isAbsolute(reference) ? reference : resolve(projectDir, reference);
}

/** 人物照片路径：沿用 `resources/` 目录约定（`photo` 可写全前缀或裸文件名）。 */
export function resolvePhotoFilePath(projectDir: string, photo: string): string {
  if (isAbsolute(photo)) return photo;
  const name = photo.startsWith(`${RESOURCES_DIR}/`) ? photo.slice(RESOURCES_DIR.length + 1) : photo;
  return join(projectDir, RESOURCES_DIR, name);
}

/** 工具版本的**单一来源**：仓库根 `package.json` 的 `version`。页面与测试不写字面版本号。 */
export const TOOL_VERSION: string = (
  JSON.parse(readFileSync(join(import.meta.dir, "..", "..", "package.json"), "utf8")) as { version: string }
).version;

/** `family.toml` 的固定文件名（项目根下）。 */
export const FAMILY_FILE = "family.toml";

/** 项目内照片目录的固定名字（相对项目根，也是 `Person.photo` 的前缀）。 */
export const RESOURCES_DIR = "resources";

/** 项目里 `family.toml` 的绝对路径。 */
export function familyPath(projectDir: string): string {
  return join(projectDir, FAMILY_FILE);
}

/** 项目是否已是单文件布局。 */
export function hasFamilyFile(projectDir: string): boolean {
  return existsSync(familyPath(projectDir));
}

/** 读单文件项目。目录里没有 `family.toml` 就抛错并说明怎么办。 `mode` 见 `ParseMode`。 */
export function loadFamily(projectDir: string, mode: ParseMode = "strict"): Family {
  if (!hasFamilyFile(projectDir)) {
    throw new Error(
      `${projectDir} 里没有 ${FAMILY_FILE}。族谱项目就是一个 family.toml，用 "genealogy init <name>" 新建一个。`,
    );
  }
  return parseFamily(familyPath(projectDir), mode);
}

/** 写回单文件项目（原子写，见 `writeFamily`）。 */
export function saveFamily(family: Family, projectDir: string): void {
  writeFamily(family, familyPath(projectDir));
}

/** 建空项目：一个 `family.toml`，含第一世（始祖）的空人物表。已存在则返回 false。 */
export function createProject(projectDir: string, meta: { name: string; title?: string }): boolean {
  if (hasFamilyFile(projectDir)) return false;
  mkdirSync(projectDir, { recursive: true });
  saveFamily(
    { name: meta.name, title: meta.title, version: TOOL_VERSION, g: [{ n: 1, name: "始祖", p: [] }] },
    projectDir,
  );
  return true;
}

/** 把项目照片目录拷到输出目录；没有照片目录时返回 false。 */
export function copyPhotos(projectDir: string, outputDir: string): boolean {
  const source = join(projectDir, RESOURCES_DIR);
  if (!existsSync(source)) return false;
  const target = join(outputDir, RESOURCES_DIR);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
  return true;
}

/** 校验每个人引用的照片与 `[pdf]` 资源都真实存在；缺档只报 warning。 */
export function validatePhotos(family: Family, projectDir: string): FamilyIssue[] {
  const issues: FamilyIssue[] = [];
  for (const gen of family.g) {
    for (const person of gen.p) {
      if (!person.photo) continue;
      const target = resolvePhotoFilePath(projectDir, person.photo);
      if (existsSync(target)) continue;
      issues.push({ level: "warning", message: `照片缺失：${person.photo}（${person.name}）`, id: person.id });
    }
  }

  const pdfResources: [string, string | undefined][] = [
    ["pdf.font", family.pdf?.font],
    ["pdf.font_bold", family.pdf?.font_bold],
  ];
  for (const [field, reference] of pdfResources) {
    if (!reference) continue;
    const target = resolveProjectFilePath(projectDir, reference);
    if (existsSync(target)) continue;
    issues.push({ level: "warning", message: `PDF 资源缺失：${field} = ${reference}（导出将降级）` });
  }
  return issues;
}
