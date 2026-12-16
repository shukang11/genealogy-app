/**
 * PDF worker — runs under Node.js, not Bun.
 *
 * Playwright's `chromium.launch()` hangs under Bun, so `PdfOutputPlugin` spawns this
 * script as a child process. HTML arrives on stdin, the PDF is written to argv[2].
 * Browsers are tried in order: system Edge → system Chrome → Playwright's chromium.
 */
import { chromium } from "playwright";

const outPath = process.argv[2];
const paperArg = process.argv[3];
const paper = paperArg === "B5" ? "B5" : "A4";
if (!outPath) {
  console.error("usage: node pdf-worker.mjs <output.pdf> [A4|B5]  (HTML on stdin)");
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

// 纯 JS：这个文件由 Node 直接执行，不能出现 TS 注解（Node 22 会直接语法报错）。
const failures = [];
let browser;
for (const candidate of CANDIDATES) {
  try {
    browser = await chromium.launch(candidate.channel ? { channel: candidate.channel } : {});
    break;
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : String(error);
    failures.push(`  - ${candidate.label}：${reason}`);
  }
}

if (!browser) {
  console.error(
    "PDF 导出失败：找不到可用的 Chromium 内核浏览器。已尝试：\n" +
      failures.join("\n") +
      "\n任选其一修复：\n  1) 安装 Microsoft Edge 或 Google Chrome（推荐）\n  2) 运行 `bunx playwright install chromium`\n",
  );
  process.exit(1);
}

const version = browser.version();
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.pdf({
    path: outPath,
    format: paper,
    preferCSSPageSize: true,
    printBackground: true,
    outline: true,
    tagged: true,
  });
  console.error(`[pdf] 渲染完成，浏览器 ${version}（${paper}）`);
} catch (error) {
  console.error(`PDF 渲染失败（浏览器 ${version}）：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
