/** @jsxImportSource hono/jsx */
/**
 * Generate Output Page — 向导式「选择产物 → 生成并预览 → 下载」。
 *
 * Web 侧职责：生成 + 预览（真实产物 iframe）+ 下载产物；
 * 磁盘导出工作流归属 CLI（genealogy generate），二者共享同一生成链路
 * （/api/generate 与 CLI 均走 core Generator + HtmlOutputPlugin / PdfOutputPlugin）。
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { Project } from "@genealogy/core";

const TEMPLATES = [
  { value: "modern", label: "现代风格 (modern)", hint: "现代简洁版式，交互式世系图，适合年轻一代阅读" },
  { value: "generation", label: "传统世代风格 (generation)", hint: "传统世代列表版式，仿古排版" },
];

/** 1–99 → 中文数字（用于「十一代入谱」文案）；其余回退十进制。 */
function cnNum(n: number): string {
  if (n < 1 || n > 99) return String(n);
  const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (n < 10) return digits[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const t = tens === 1 ? "十" : digits[tens] + "十";
  return t + (ones ? digits[ones] : "");
}

export default function GenerateOutputPage() {
  const path = getProjectPath();

  // 待编数据统计（SSR 展示用）：与 Layout 相同的项目装载路径
  let stats: { name: string; persons: number; generations: number } | null = null;
  if (path) {
    try {
      const project = new Project(path);
      project.load();
      stats = {
        name: project.getMetadata().name ?? "",
        persons: project.getPersonCount(),
        generations: project.getGenerationCount(),
      };
    } catch {
      stats = null;
    }
  }

  if (!path || !stats) {
    return (
      <Layout title="生成输出" currentPage="generate">
        <div class="empty-state">
          <i class="fa-regular fa-file-lines"></i>
          <p>请加载项目后查看</p>
        </div>
      </Layout>
    );
  }

  // 空态：尚无族人数据
  if (stats.persons === 0) {
    return (
      <Layout title="生成输出" currentPage="generate">
        <div class="page-header">
          <h1>生成输出</h1>
          <div class="meta">将编纂数据编译为可发布的族谱产物</div>
        </div>
        <div class="empty-state">
          <i class="fa-regular fa-file-lines"></i>
          <h3>暂无谱牒数据</h3>
          <p>请先在编辑页收录族人，并运行校验通过后，再进行生成。</p>
          <a class="btn" href="/validation"><i class="fa-solid fa-circle-check"></i> 前往校验</a>
        </div>
      </Layout>
    );
  }

  const genText = cnNum(stats.generations) + "代入谱";

  return (
    <Layout title="生成输出" currentPage="generate">
      <div class="page-header">
        <h1>生成输出</h1>
        <div class="meta">将编纂数据编译为可发布的族谱产物</div>
      </div>

      {/* ═══ 步骤条 ═══ */}
      <div class="stepper-wrap">
        <ol class="stepper" id="stepper" aria-label="生成输出流程">
          <li class="step active" id="step-1" role="button" tabindex="0" aria-current="step" onclick="goToStep(1)" onkeydown="stepKey(event, 1)">
            <span class="step-no">一</span>选择产物
          </li>
          <li class="step-arrow">›</li>
          <li class="step" id="step-2" role="button" tabindex="0" onclick="goToStep(2)" onkeydown="stepKey(event, 2)">
            <span class="step-no">二</span>预览
          </li>
          <li class="step-arrow">›</li>
          <li class="step" id="step-3" role="button" tabindex="0" aria-disabled="true" onclick="goToStep(3)" onkeydown="stepKey(event, 3)">
            <span class="step-no">三</span>下载
          </li>
        </ol>
        <div class="stepper-progress" id="stepper-progress" role="progressbar" aria-label="生成流程进度" aria-valuemin="1" aria-valuemax="3" aria-valuenow="1">
          <div class="stepper-progress-fill" id="stepper-progress-fill"></div>
        </div>
      </div>

      {/* ═══ 第 1 步 · 选择产物 + 生成配置 ═══ */}
      <div id="panel-1">
        <div class="section-title">选择产物</div>
        <div class="artifact-grid" role="radiogroup" aria-label="输出产物格式">
          <label class="artifact-card selected" id="card-html">
            <input type="radio" name="artifact" value="html" checked onchange="selectFormat('html')" />
            <span class="check" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></span>
            <div class="artifact-head">
              <span class="artifact-icon"><i class="fa-regular fa-window-maximize"></i></span>
              <h5>HTML 站点</h5>
            </div>
            <p class="artifact-desc">单页交互式站点，可搜索、可部署到任意静态托管。</p>
            <ul class="artifact-feats">
              <li><i class="fa-solid fa-circle"></i> index.html（含 D3 世系图 / 世代名录资源）</li>
              <li><i class="fa-solid fa-circle"></i> 模板可选：现代风格 / 传统世代</li>
            </ul>
            <div class="artifact-fit"><i class="fa-regular fa-moon"></i>适合：线上传阅 · 家庭网站</div>
          </label>

          <label class="artifact-card" id="card-pdf">
            <input type="radio" name="artifact" value="pdf" onchange="selectFormat('pdf')" />
            <span class="check" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></span>
            <div class="artifact-head">
              <span class="artifact-icon"><i class="fa-regular fa-file-pdf"></i></span>
              <h5>PDF 书册</h5>
            </div>
            <p class="artifact-desc">单文件 A4 书册，版式固定，适合打印与存档。</p>
            <ul class="artifact-feats">
              <li><i class="fa-solid fa-circle"></i> 封面 + 族人名录（世代分组的表格）</li>
              <li><i class="fa-solid fa-circle"></i> 按印刷优化排版，黑白打印清晰</li>
            </ul>
            <div class="artifact-fit"><i class="fa-regular fa-moon"></i>适合：打印装订 · 纸质存档</div>
          </label>
        </div>

        <div class="section-title">生成配置</div>
        <div class="config-card">
          <div class="config-row">
            <span class="config-label">待编数据</span>
            <span class="config-value"><i class="fa-solid fa-database"></i> {stats.persons} 名族人 · {genText}</span>
            <span class="config-note">来自 {stats.name}</span>
          </div>
          {/* HTML 专属：模板 */}
          <div class="config-row" id="cfg-html-template">
            <span class="config-label">模板</span>
            <span class="config-value">
              <select class="config-select" id="template-select" onchange="updateTemplateHint()">
                {TEMPLATES.map((t) => (
                  <option value={t.value} data-hint={t.hint}>{t.label}</option>
                ))}
              </select>
            </span>
            <span class="config-hint" id="template-hint">{TEMPLATES[0].hint}</span>
          </div>
          {/* HTML 专属：内容开关（审计缺口，标注规划中） */}
          <div class="config-row" id="cfg-html-content">
            <span class="config-label">包含内容 <span class="tag-planned">规划中</span></span>
            <span class="config-value">
              <span class="config-tag active-tag">世系图</span>
              <span class="config-tag active-tag">族人名录</span>
              <span class="config-tag active-tag">生平故事</span>
              <span class="config-tag">附录</span>
            </span>
          </div>
          {/* PDF 专属：版式说明 */}
          <div class="config-row" id="cfg-pdf-layout" hidden>
            <span class="config-label">版式</span>
            <span class="config-value">A4 · 边距 18mm · 打印友好</span>
          </div>
          <div class="config-row" id="cfg-pdf-cover" hidden>
            <span class="config-label">封面</span>
            <span class="config-value">族名 · 代序统计 · 版本</span>
          </div>
          <div class="config-row" id="cfg-pdf-body" hidden>
            <span class="config-label">正文</span>
            <span class="config-value">族人名录（按世代分组表格，不跨页截断）</span>
          </div>
        </div>

        <div class="gen-actions">
          <button class="btn btn-primary" id="generate-btn" onclick="generatePreview()">
            <i class="fa-solid fa-eye"></i> 生成并预览
          </button>
        </div>
      </div>

      {/* ═══ 第 2 步 · 产物预览（真实产物 iframe）═══ */}
      <div id="preview-section" hidden>
        <div class="section-title" style="margin-top: var(--sa-space-lg);">产物预览</div>
        <div class="preview-panel">
          <div class="preview-header">
            <i class="fa-regular fa-eye"></i>
            <span id="preview-title">产物预览</span>
            <span class="preview-meta" id="preview-meta"></span>
          </div>
          <div class="preview-loading" id="preview-loading">
            <div class="skeleton skeleton-line" style="height: 1rem; margin-bottom: 0.6rem;"></div>
            <div class="skeleton skeleton-line" style="height: 1rem; width: 60%; margin-bottom: 0.6rem;"></div>
            <div class="progress-bar" style="margin-top: 0.75rem;"><div class="progress-bar-fill" style="width: 100%;"></div></div>
            <p class="preview-loading-text">正在编译产物，请稍候…</p>
          </div>
          <div id="preview-error" class="error-banner" hidden>
            <i class="fa-solid fa-circle-exclamation"></i>
            <span id="preview-error-text"></span>
          </div>
          <div class="preview-body" id="preview-body" hidden>
            <div class="preview-frame">
              {/* HTML 站点：真实产物 /output/index.html（浏览器外壳） */}
              <div class="preview-site" id="site-html">
                <div class="browser-bar">
                  <span class="dot"></span><span class="dot"></span><span class="dot"></span>
                  <span class="browser-url"><i class="fa-solid fa-lock"></i>/output/index.html</span>
                </div>
                <iframe id="preview-frame" title="HTML 站点预览" src="about:blank"></iframe>
              </div>
              {/* PDF 书册：真实产物 /output/genealogy.pdf */}
              <div class="preview-site" id="site-pdf" hidden>
                <div class="browser-bar">
                  <span class="dot"></span><span class="dot"></span><span class="dot"></span>
                  <span class="browser-url"><i class="fa-solid fa-lock"></i>/output/genealogy.pdf</span>
                </div>
                <iframe id="preview-frame-pdf" title="PDF 书册预览" src="about:blank"></iframe>
              </div>
            </div>
            <div class="preview-caption">
              <span id="preview-caption-text"></span>
            </div>
            <div class="preview-toolbar">
              <button class="btn btn-sm" onclick="goToStep(1)">
                <i class="fa-solid fa-arrow-left"></i> 上一步
              </button>
              <button class="btn btn-sm" onclick="generatePreview()">
                <i class="fa-solid fa-rotate"></i> 重新生成预览
              </button>
              <span class="spacer"></span>
              <a class="btn btn-sm" id="open-link" href="/output/index.html" target="_blank" hidden>
                <i class="fa-solid fa-arrow-up-right-from-square"></i> 在浏览器打开
              </a>
              <button class="btn btn-sm btn-primary" id="download-btn" onclick="goToStep(3)">
                <i class="fa-solid fa-file-arrow-down"></i> 下一步：下载
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ═══ 第 3 步 · 下载产物（Web = 下载；CLI = 导出到 output/）═══ */}
      <div id="download-section" hidden>
        <div class="success-banner">
          <i class="fa-solid fa-circle-check"></i>
          <span id="download-status">生成完成，请在下方下载产物</span>
        </div>

        <div class="export-actions" style="margin-top: var(--sa-space-sm);">
          <button class="btn btn-sm" onclick="goToStep(2)">
            <i class="fa-solid fa-arrow-left"></i> 上一步：返回预览
          </button>
          <button class="btn btn-sm" onclick="goToStep(1)">
            <i class="fa-solid fa-sliders"></i> 返回选择，重新调整
          </button>
          <span class="spacer" style="flex:1"></span>
          <button class="btn btn-sm btn-primary" id="download-now" type="button" onclick="startDownload()">
            <i class="fa-solid fa-download"></i> <span id="download-now-label">下载 ZIP</span>
          </button>
        </div>
        <iframe id="download-frame" name="download-frame" hidden title="下载"></iframe>

        <div class="section-title">
          输出文件列表
          <span class="tag-planned">多页站点规划中</span>
        </div>

        {/* HTML 产物 */}
        <div id="file-list-html" hidden>
          <div class="dir-tree" id="dir-tree-html" style="margin-bottom: var(--sa-space-md);"></div>
          <div class="file-list" id="file-rows-html"></div>
        </div>

        {/* PDF 产物 */}
        <div id="file-list-pdf" hidden>
          <div class="file-list">
            <div class="file-item">
              <i class="fa-solid fa-file-pdf"></i>
              <span class="file-path">output/genealogy.pdf</span>
              <span class="file-size" id="pdf-file-size"></span>
              <a class="file-action" id="pdf-download-link" href="/api/generate/download?format=pdf" target="download-frame">
                <i class="fa-solid fa-download"></i> 下载
              </a>
            </div>
          </div>
        </div>
        <p class="preview-caption" style="text-align: left; padding-left: 0;">
          说明：HTML 站点打成一个 zip 下载；PDF 由浏览器弹出保存。文件同时写在项目 output/ 目录，CLI 的 <code>genealogy generate</code> 走同一条生成链路。
        </p>
      </div>

      {html`
<script>
// 项目名由客户端 /api/project 获取：不在服务端向脚本注入数据，
// 避免 hono/html 对插值做 HTML 转义（引号会变成实体）破坏脚本语法
let projectName = "";
(async function loadProjectName() {
  try {
    const res = await fetch("/api/project");
    if (res.ok) {
      const data = await res.json();
      if (data && data.name) projectName = data.name;
    }
  } catch { /* 名称仅辅助展示，失败不阻断 */ }
})();

let format = "html";
let generated = false;   // 已生成（决定步骤三「下载」是否可达）
let pendingDownload = false; // 本次生成后，第一次进入第三步时发起下载
let lastFiles = [];      // /api/generate 返回的文件清单 { path, size }

function selectFormat(fmt) {
  format = fmt;
  document.getElementById("card-html").classList.toggle("selected", fmt === "html");
  document.getElementById("card-pdf").classList.toggle("selected", fmt === "pdf");
  document.getElementById("cfg-html-template").hidden = fmt !== "html";
  document.getElementById("cfg-html-content").hidden = fmt !== "html";
  document.getElementById("cfg-pdf-layout").hidden = fmt !== "pdf";
  document.getElementById("cfg-pdf-cover").hidden = fmt !== "pdf";
  document.getElementById("cfg-pdf-body").hidden = fmt !== "pdf";
  document.getElementById("open-link").hidden = fmt !== "html";
  generated = false;
  pendingDownload = false;
  updateStepAccessibility();
  showPanel(1);
}

function updateTemplateHint() {
  const sel = document.getElementById("template-select");
  const opt = sel.options[sel.selectedIndex];
  document.getElementById("template-hint").textContent = (opt && opt.dataset.hint) || "";
}

const STEP_NO = ["一", "二", "三"];

function setStep(n) {
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById("step-" + i);
    el.className = i === n ? "step active" : i < n ? "step done" : "step";
    el.querySelector(".step-no").textContent = i < n ? "✓" : STEP_NO[i - 1];
  }
  updateProgress(n);
  updateStepAccessibility();
}

function updateProgress(n) {
  const fill = document.getElementById("stepper-progress-fill");
  document.getElementById("stepper-progress").setAttribute("aria-valuenow", String(n));
  fill.style.width = (n * 33.33) + "%";
}

function showPanel(n) {
  document.getElementById("panel-1").hidden = n !== 1;
  document.getElementById("preview-section").hidden = n !== 2;
  document.getElementById("download-section").hidden = n !== 3;
  setStep(n);
}

function goToStep(n) {
  if (n === 1) {
    showPanel(1);
    document.getElementById("stepper").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (n === 2) {
    const sec = document.getElementById("preview-section");
    if (sec.hidden) { generatePreview(); return; }
    showPanel(2);
    sec.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (n === 3) {
    if (!generated) return;
    showPanel(3);
    document.getElementById("download-section").scrollIntoView({ behavior: "smooth", block: "start" });
    if (pendingDownload) {
      pendingDownload = false;
      startDownload();
    }
  }
}

/** 把当前产物交给浏览器保存。走隐藏 iframe，失败时不会离开向导页。 */
function startDownload() {
  const frame = document.getElementById("download-frame");
  frame.src = "/api/generate/download?format=" + encodeURIComponent(format) + "&ts=" + Date.now();
}

function stepKey(ev, n) {
  if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); goToStep(n); }
}

function updateStepAccessibility() {
  const step3 = document.getElementById("step-3");
  step3.setAttribute("aria-disabled", generated ? "false" : "true");
}

function fmtSize(bytes) {
  return bytes >= 1024 ? Math.round(bytes / 1024) + " KB" : bytes + " B";
}

/* 目录树：按路径分组绘制（目录在前） */
function buildTree(files) {
  const root = {};
  for (const f of files) {
    const parts = f.path.split("/");
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      node[parts[i]] = node[parts[i]] || {};
      node = node[parts[i]];
    }
  }
  const lines = [];
  const renderDir = (dir, indent) => {
    const names = Object.keys(dir).sort();
    for (const name of names) {
      lines.push(
        '<span class="tree-line indent-' + indent + '"><span class="dir"><i class="fa-solid fa-folder"></i> ' + name + "/</span></span>"
      );
      renderDir(dir[name], indent + 1);
    }
  };
  renderDir(root, 0);
  return lines.join("");
}

function renderFileList() {
  const htmlBox = document.getElementById("file-list-html");
  const pdfBox = document.getElementById("file-list-pdf");
  const label = document.getElementById("download-now-label");
  const status = document.getElementById("download-status");
  if (format === "html") {
    label.textContent = "下载 ZIP";
    status.textContent = "站点已生成。进入本步会下载 zip；若没有开始，请点击「下载 ZIP」。";
    htmlBox.hidden = false;
    pdfBox.hidden = true;
    const siteFiles = lastFiles.filter(function (f) { return !f.path.toLowerCase().endsWith(".pdf"); });
    document.getElementById("dir-tree-html").innerHTML = buildTree(siteFiles);
    const rows = document.getElementById("file-rows-html");
    rows.innerHTML = siteFiles
      .map(function (f) {
        const icon = f.path.endsWith(".css") || f.path.endsWith(".js") ? "fa-file-code" : "fa-file-lines";
        return (
          '<div class="file-item"><i class="fa-solid ' + icon + '"></i>' +
          '<span class="file-path">output/' + f.path + '</span>' +
          '<span class="file-size">' + fmtSize(f.size) + '</span>' +
          "</div>"
        );
      })
      .join("");
  } else {
    label.textContent = "下载 PDF";
    status.textContent = "PDF 已生成。进入本步会弹出保存；若没有弹出，请点击「下载 PDF」。";
    htmlBox.hidden = true;
    pdfBox.hidden = false;
    const pdf = lastFiles.find(function (f) { return f.path.endsWith("genealogy.pdf"); });
    document.getElementById("pdf-file-size").textContent = pdf ? "A4 · " + fmtSize(pdf.size) : "";
  }
}

function applyTemplatePreview() {
  const isGeneration = document.getElementById("template-select").value === "generation";
  document.getElementById("preview-title").textContent = isGeneration
    ? "产物预览 · HTML 站点（传统世代）"
    : "产物预览 · HTML 站点（现代）";
}

async function generatePreview() {
  showPanel(2);
  const loading = document.getElementById("preview-loading");
  const errorBox = document.getElementById("preview-error");
  const body = document.getElementById("preview-body");
  loading.hidden = false;
  errorBox.hidden = true;
  body.hidden = true;
  document.getElementById("preview-section").scrollIntoView({ behavior: "smooth", block: "start" });

  const template = document.getElementById("template-select").value;
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template, format }),
    });
    let data;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok || data.error) throw new Error(data.error || ("生成失败（HTTP " + res.status + "）"));
    lastFiles = data.files || [];

    // 真实产物预览
    if (format === "html") {
      document.getElementById("site-html").hidden = false;
      document.getElementById("site-pdf").hidden = true;
      document.getElementById("preview-frame").src = "/output/index.html";
      document.getElementById("preview-title").textContent = "产物预览 · HTML 站点";
      applyTemplatePreview();
      document.getElementById("preview-meta").textContent = "模板：" + template + (projectName ? " · " + projectName : "");
      document.getElementById("open-link").href = "/output/index.html";
      document.getElementById("preview-caption-text").textContent =
        "与 output/ 站点一致的产物版式（真实文件，模板：" + template + "）";
    } else {
      document.getElementById("site-html").hidden = true;
      document.getElementById("site-pdf").hidden = false;
      document.getElementById("preview-frame-pdf").src = "/output/genealogy.pdf";
      document.getElementById("preview-title").textContent = "产物预览 · PDF 书册";
      document.getElementById("preview-meta").textContent = "A4 打印" + (projectName ? " · " + projectName : "");
      document.getElementById("preview-caption-text").textContent =
        "与 genealogy.pdf 一致的 A4 打印书册版式（封面 + 族人名录）";
    }

    loading.hidden = true;
    body.hidden = false;
    generated = true;
    pendingDownload = true;
    renderFileList();
    updateStepAccessibility();
  } catch (err) {
    loading.hidden = true;
    document.getElementById("preview-error-text").textContent = err.message || "生成失败";
    errorBox.hidden = false;
  }
}

updateTemplateHint();
updateStepAccessibility();
updateProgress(1);
</script>
      `}
    </Layout>
  );
}