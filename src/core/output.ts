/**
 * 输出层：渲染器把 `Family` 变成 HTML 文本，插件只负责把成品写到输出目录。
 *
 * 两个插件：`HtmlOutputPlugin`（index.html + 仓库根 `assets/` + 项目照片）和
 * `PdfOutputPlugin`（封面 + 世系录，交给 Node 子进程里的 headless Chromium 打印）。
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Family, PdfConfig } from "./family";
import { copyPhotos, resolveProjectFilePath } from "./project";

/** 一个产出文件。PDF 的 content 为空（内容在磁盘上）。 */
export type OutputFile = { path: string; content: string };

/**
 * PDF 模板的已解析输入：配置合并完成、本地字体已转为 `data:` URI。
 * `renderPdfTemplate` 只消费这些值，不再读盘。
 */
export type PdfRenderOptions = {
  paper: "A4" | "B5";
  fontSize: "standard" | "large";
  theme: "print" | "classic";
  seal?: string;
  subtitle?: string;
  colophon?: string;
  fontSrc?: string;
  fontBoldSrc?: string;
};

/** 模板渲染器：模板名 + 族谱模型 → 完整 HTML 文本。 */
export type TemplateRenderer = {
  render(templateName: string, family: Family, options?: Partial<PdfRenderOptions>): string;
};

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
function runNodeWorker(html: string, outputPath: string, paper: "A4" | "B5" = "A4"): Promise<void> {
  const { promise, resolve: done, reject } = Promise.withResolvers<void>();
  const child = spawn("node", [WORKER_PATH, outputPath, paper], { stdio: ["pipe", "inherit", "pipe"] });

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

/** CLI 传入的 PDF 覆盖项（`--font` / `--paper` / `--theme`）。 */
export type PdfCliOptions = Partial<Omit<PdfConfig, "paper" | "theme">> & { paper?: string; theme?: string };

const MIME_BY_EXT: Record<string, string> = {
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".eot": "application/vnd.ms-fontobject",
};

/** 本地字体文件 → 自包含 `data:` URI（离线 PDF 不依赖 baseURL 或外部文件）。 */
function fileToDataUri(filePath: string): string {
  const mime = MIME_BY_EXT[extname(filePath).toLowerCase()] ?? "application/octet-stream";
  return `data:${mime};base64,${readFileSync(filePath).toString("base64")}`;
}

/** 合并三层配置：CLI > family.toml `[pdf]` > 默认值。 */
export function resolvePdfOptions(
  familyPdf: PdfConfig | undefined,
  cli: PdfCliOptions | undefined,
): {
  paper: "A4" | "B5";
  fontSize: "standard" | "large";
  theme: "print" | "classic";
  font?: string;
  font_bold?: string;
  seal?: string;
  subtitle?: string;
  colophon?: string;
} {
  const base = familyPdf ?? {};
  const override = cli ?? {};
  const rawPaper = override.paper ?? base.paper ?? "A4";
  const paper: "A4" | "B5" = rawPaper === "B5" ? "B5" : "A4";
  if (override.paper !== undefined && override.paper !== "A4" && override.paper !== "B5") {
    console.warn(`⚠ PDF 警告：--paper 仅支持 A4 或 B5，收到 ${String(override.paper)}，改用 ${paper}`);
  }
  const rawFontSize = override.font_size ?? base.font_size ?? "standard";
  const fontSize: "standard" | "large" = rawFontSize === "large" ? "large" : "standard";
  const rawTheme = override.theme ?? base.theme ?? "classic";
  const theme: "print" | "classic" = rawTheme === "print" ? "print" : "classic";
  if (override.theme !== undefined && override.theme !== "print" && override.theme !== "classic") {
    console.warn(`⚠ PDF 警告：--theme 仅支持 classic 或 print，收到 ${String(override.theme)}，改用 ${theme}`);
  }
  return {
    paper,
    fontSize,
    theme,
    font: override.font ?? base.font,
    font_bold: override.font_bold ?? base.font_bold,
    seal: override.seal ?? base.seal,
    subtitle: override.subtitle ?? base.subtitle,
    colophon: override.colophon ?? base.colophon,
  };
}

export class PdfOutputPlugin implements OutputPlugin {
  name = "pdf";
  description = "Generate a read-only PDF (cover + roster) from genealogy data";

  constructor(
    private renderer: TemplateRenderer,
    private projectPath?: string,
    private pdfCliOptions: PdfCliOptions = {},
  ) {}

  async generate(family: Family, options: { outputDir: string }): Promise<{ files: OutputFile[] }> {
    const { outputDir } = options;
    mkdirSync(outputDir, { recursive: true });
    const outputPath = join(outputDir, "genealogy.pdf");
    const projectDir = this.projectPath ?? process.cwd();
    const resolved = resolvePdfOptions(family.pdf, this.pdfCliOptions);

    const loadAsset = (reference: string, label: string): string | undefined => {
      const filePath = resolveProjectFilePath(projectDir, reference);
      if (!existsSync(filePath)) {
        console.warn(`⚠ PDF 警告：找不到 ${label}（${reference}），已降级省略`);
        return undefined;
      }
      try {
        return fileToDataUri(filePath);
      } catch (error) {
        console.warn(
          `⚠ PDF 警告：读取 ${label} 失败（${reference}）：${error instanceof Error ? error.message : String(error)}，已降级省略`,
        );
        return undefined;
      }
    };

    const fontSrc = resolved.font ? loadAsset(resolved.font, "pdf.font") : undefined;
    const fontBoldSrc = resolved.font_bold ? loadAsset(resolved.font_bold, "pdf.font_bold") : undefined;

    const renderOptions: PdfRenderOptions = {
      paper: resolved.paper,
      fontSize: resolved.fontSize,
      theme: resolved.theme,
      ...(resolved.seal !== undefined ? { seal: resolved.seal } : {}),
      ...(resolved.subtitle !== undefined ? { subtitle: resolved.subtitle } : {}),
      ...(resolved.colophon !== undefined ? { colophon: resolved.colophon } : {}),
      ...(fontSrc !== undefined ? { fontSrc } : {}),
      ...(fontBoldSrc !== undefined ? { fontBoldSrc } : {}),
    };

    await runNodeWorker(this.renderer.render("pdf", family, renderOptions), outputPath, resolved.paper);
    return { files: [{ path: outputPath, content: "" }] };
  }
}
