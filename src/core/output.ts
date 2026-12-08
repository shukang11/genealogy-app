/**
 * 输出层：渲染器把 `Family` 变成 HTML 文本，插件只负责把成品写到输出目录。
 *
 * 两个插件：`HtmlOutputPlugin`（index.html + 仓库根 `assets/` + 项目照片）和
 * `PdfOutputPlugin`（封面 + 世系录，交给 Node 子进程里的 headless Chromium 打印）。
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Family } from "./family";
import { copyPhotos } from "./project";

/** 一个产出文件。PDF 的 content 为空（内容在磁盘上）。 */
export type OutputFile = { path: string; content: string };

/** 模板渲染器：模板名 + 族谱模型 → 完整 HTML 文本。 */
export type TemplateRenderer = { render(templateName: string, family: Family): string };

/** 输出插件：HTML / PDF 都实现它。 */
export type OutputPlugin = {
  name: string;
  description: string;
  generate(family: Family, options: { outputDir: string }): Promise<{ files: OutputFile[] }>;
};

/** 仓库根 `assets/`（唯一真源）；生成期不读别处。 */
const ASSET_ROOT = resolve(import.meta.dir, "..", "..", "assets");

export class HtmlOutputPlugin implements OutputPlugin {
  name = "html";
  description = "Generate interactive HTML genealogy pages";

  constructor(
    private renderer: TemplateRenderer,
    private templateName = "fused",
    private projectPath?: string,
  ) {}

  async generate(family: Family, options: { outputDir: string }): Promise<{ files: OutputFile[] }> {
    const { outputDir } = options;
    const html = this.renderer.render(this.templateName, family);
    mkdirSync(outputDir, { recursive: true });
    const outputPath = join(outputDir, "index.html");
    writeFileSync(outputPath, html, "utf-8");

    if (existsSync(ASSET_ROOT)) {
      const target = join(outputDir, "assets");
      if (existsSync(target)) rmSync(target, { recursive: true });
      cpSync(ASSET_ROOT, target, { recursive: true });
    }
    if (this.projectPath) copyPhotos(this.projectPath, outputDir);

    return { files: [{ path: outputPath, content: html }] };
  }
}

const WORKER_PATH = fileURLToPath(new URL("./pdf-worker.mjs", import.meta.url));

/** 把 HTML 流给 Node worker，等它把 PDF 写出来。 */
function runNodeWorker(html: string, outputPath: string): Promise<void> {
  const { promise, resolve: done, reject } = Promise.withResolvers<void>();
  const child = spawn("node", [WORKER_PATH, outputPath], { stdio: ["pipe", "inherit", "pipe"] });

  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  child.on("error", (error) => {
    reject(new Error("PDF 导出需要 Node.js 运行时（未找到 `node` 可执行文件）：" + error.message));
  });
  child.on("exit", (code) => {
    if (code === 0) done();
    else reject(new Error(`PDF 导出失败（Node 退出码 ${code}）。${stderr.trim()}`));
  });

  child.stdin.write(html);
  child.stdin.end();
  return promise;
}

export class PdfOutputPlugin implements OutputPlugin {
  name = "pdf";
  description = "Generate a read-only PDF (cover + roster) from genealogy data";

  constructor(private renderer: TemplateRenderer) {}

  async generate(family: Family, options: { outputDir: string }): Promise<{ files: OutputFile[] }> {
    const { outputDir } = options;
    mkdirSync(outputDir, { recursive: true });
    const outputPath = join(outputDir, "genealogy.pdf");
    await runNodeWorker(this.renderer.render("pdf", family), outputPath);
    return { files: [{ path: outputPath, content: "" }] };
  }
}
