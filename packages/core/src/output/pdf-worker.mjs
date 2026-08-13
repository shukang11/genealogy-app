/**
 * PdfOutputPlugin worker — runs under Node.js, not Bun.
 *
 * Playwright's chromium.launch() hangs under the Bun runtime, so the
 * PdfOutputPlugin spawns this Node script as a child process to perform the
 * actual HTML → PDF print. The rendered HTML arrives on stdin; the PDF is
 * written to the path given as argv[2].
 *
 * Exit codes: 0 = success, 1 = browser/print error.
 */

import { chromium } from "playwright";

const outPath = process.argv[2];
if (!outPath) {
  console.error("usage: node pdf-worker.mjs <output.pdf>  (HTML on stdin)");
  process.exit(1);
}

let html = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) html += chunk;

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.pdf({
    path: outPath,
    format: "A4",
    preferCSSPageSize: true,
    printBackground: true,
  });
} catch (err) {
  console.error(
    "PDF 导出失败：需要 Playwright Chromium（先运行 `bunx playwright install chromium`）。" +
      (err instanceof Error ? ` ${err.message}` : ""),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
}
