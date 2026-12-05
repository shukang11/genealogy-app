/**
 * 输出调度：把渲染上下文交给各 OutputPlugin，写到同一个输出目录。
 * 装载与校验在 `load.ts` / `family.ts`；这里只管「有上下文了 → 出成品」。
 */
import type { OutputFile, OutputPlugin, TemplateData } from "../types";

export async function runOutputPlugins(
  templateData: TemplateData,
  plugins: OutputPlugin[],
  outputDir: string,
): Promise<OutputFile[]> {
  const files: OutputFile[] = [];
  for (const plugin of plugins) {
    const result = await plugin.generate(templateData, { outputDir });
    files.push(...result.files);
  }
  return files;
}
