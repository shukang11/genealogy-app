/**
 * PdfOutputPlugin worker — runs under Node.js, not Bun.
 *
 * Playwright's chromium.launch() hangs under the Bun runtime, so the
 * PdfOutputPlugin spawns this Node script as a child process to perform the
 * actual HTML → PDF print. The rendered HTML arrives on stdin; the PDF is
 * written to the path given as argv[2].
 *
 * Browsers are tried in order: system Edge → system Chrome → Playwright's
 * bundled chromium. Developer machines usually already ship Edge or Chrome, so
 * no ~150 MB download is needed; CI/containers fall back to the bundled build.
 *
 * Exit codes: 0 = success, 1 = browser/print error.
 */

import { chromium } from "playwright";

const outPath = process.argv[2];
if (!outPath) {
  console.error("usage: node pdf-worker.mjs <output.pdf>  (HTML on stdin)");
  process.exit(1);
}

const CANDIDATES = [
  { channel: "msedge", label: "Microsoft Edge（系统）" },
  { channel: "chrome", label: "Google Chrome（系统）" },
  { label: "Playwright 自带 chromium" },
];

let html = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) html += chunk;

const failures = [];
let browser;
for (const candidate of CANDIDATES) {
  try {
    browser = await chromium.launch(candidate.channel ? { channel: candidate.channel } : {});
    break;
  } catch (err) {
    const reason = err instanceof Error ? err.message.split("\n")[0] : String(err);
    failures.push(`  - ${candidate.label}：${reason}`);
  }
}

if (!browser) {
  console.error(
    "PDF 导出失败：找不到可用的 Chromium 内核浏览器。已尝试：\n" +
      failures.join("\n") +
      "\n任选其一修复：\n" +
      "  1) 安装 Microsoft Edge 或 Google Chrome（推荐，无需额外下载）\n" +
      "  2) 运行 `bunx playwright install chromium` 下载 Playwright 自带浏览器\n",
  );
  process.exit(1);
}

const version = browser.version();
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.pdf({
    path: outPath,
    format: "A4",
    preferCSSPageSize: true,
    printBackground: true,
  });
  console.error(`[pdf] 渲染完成，浏览器 ${version}`);
} catch (err) {
  console.error(
    "PDF 渲染失败（浏览器 " + version + "）：" + (err instanceof Error ? err.message : String(err)),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
}
