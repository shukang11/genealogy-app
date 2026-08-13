/**
 * PdfOutputPlugin — generates a read-only PDF (cover + roster).
 *
 * Implements the OutputPlugin interface from @genealogy/core.
 * Renders the "pdf" print template to HTML, then prints it to a PDF via
 * headless Chromium (Playwright).
 *
 * Playwright's chromium.launch() hangs under the Bun runtime, so the actual
 * print runs in a Node.js child process (pdf-worker.mjs); HTML is streamed
 * over stdin. Requires a `node` binary on PATH.
 */

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { OutputPlugin, OutputFile, TemplateData, TemplateRenderer } from "../types";

const WORKER_PATH = fileURLToPath(new URL("./pdf-worker.mjs", import.meta.url));

const PDF_FILENAME = "genealogy.pdf";

/** Stream HTML to the Node worker and await the PDF output. */
function runNodeWorker(html: string, outputPath: string): Promise<void> {
  const { promise, resolve, reject } = Promise.withResolvers<void>();

  const child = spawn("node", [WORKER_PATH, outputPath], {
    stdio: ["pipe", "inherit", "pipe"],
  });

  let stderr = "";
  child.stderr?.on("data", (d: Buffer) => {
    stderr += d.toString();
  });

  child.on("error", (err) => {
    reject(
      new Error(
        "PDF 导出需要 Node.js 运行时（未找到 `node` 可执行文件）：" + err.message,
      ),
    );
  });

  child.on("exit", (code) => {
    if (code === 0) {
      resolve();
    } else {
      reject(
        new Error(
          "PDF 导出失败（Node 退出码 " + code + "）。" + (stderr.trim() ? " " + stderr.trim() : ""),
        ),
      );
    }
  });

  child.stdin.write(html);
  child.stdin.end();

  return promise;
}

export class PdfOutputPlugin implements OutputPlugin {
  name = "pdf";
  description = "Generate a read-only PDF (cover + roster) from genealogy data";

  private renderer: TemplateRenderer;

  constructor(renderer: TemplateRenderer) {
    this.renderer = renderer;
  }

  async generate(
    data: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<{ files: OutputFile[] }> {
    const outputDir = options.outputDir as string;
    const html = this.renderer.render("pdf", data as unknown as TemplateData);

    mkdirSync(outputDir, { recursive: true });
    const outputPath = join(outputDir, PDF_FILENAME);

    await runNodeWorker(html, outputPath);

    return { files: [{ path: outputPath, content: "" }] };
  }
}
