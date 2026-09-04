/** @jsxImportSource hono/jsx */
/**
 * Generate Output Page — compile genealogy data to HTML and/or PDF.
 *
 * Client-side: pick format (html / both / pdf) and style template, click
 * generate, then preview inline via iframe (no download required).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";

const TEMPLATE_OPTIONS = [
  { value: "modern", label: "现代风格 (modern)", hint: "现代简洁版式，适合年轻一代阅读" },
  { value: "generation", label: "传统世代风格 (generation)", hint: "传统世代风格，仿古排版" },
];

export default function GenerateOutputPage() {
  if (!getProjectPath()) {
    return (
      <Layout title="生成输出" currentPage="generate">
        <div class="empty-state"><i class="fa-regular fa-file-lines"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  return (
    <Layout title="生成输出" currentPage="generate">
      <div class="page-header">
        <h1>生成输出</h1>
      </div>

      <div class="card" style="max-width: 560px;">
        <p style="color: var(--text-secondary); margin-bottom: var(--space-md);">
          选择输出格式与风格，生成后可在页面内直接预览。
        </p>

        <div style="margin-bottom: var(--space-md);">
          <label style="display: block; font-size: var(--text-sm); font-weight: 500; margin-bottom: var(--space-2xs);">输出格式</label>
          <div style="display: flex; gap: var(--space-md); flex-wrap: wrap;">
            <label style="display: flex; align-items: center; gap: var(--space-2xs); cursor: pointer; font-size: var(--text-sm);">
              <input type="radio" name="format" value="html" checked onchange="updateFormat()" />
              仅 HTML
            </label>
            <label style="display: flex; align-items: center; gap: var(--space-2xs); cursor: pointer; font-size: var(--text-sm);">
              <input type="radio" name="format" value="both" onchange="updateFormat()" />
              HTML + PDF
            </label>
            <label style="display: flex; align-items: center; gap: var(--space-2xs); cursor: pointer; font-size: var(--text-sm);">
              <input type="radio" name="format" value="pdf" onchange="updateFormat()" />
              仅 PDF
            </label>
          </div>
        </div>

        <div style="margin-bottom: var(--space-md);">
          <label style="display: block; font-size: var(--text-sm); font-weight: 500; margin-bottom: var(--space-2xs);">输出风格</label>
          <select id="template-select" class="field" style="max-width: 300px;" onchange="updateTemplateHint()">
            {TEMPLATE_OPTIONS.map((t) => (
              <option value={t.value}>{t.label}</option>
            ))}
          </select>
          <p id="template-hint" style="font-size: var(--text-xs); color: var(--text-muted); margin-top: var(--space-2xs);">
            {TEMPLATE_OPTIONS[0].hint}
          </p>
        </div>

        <button class="btn btn-primary" onclick="generateOutput()">
          <i class="fa-solid fa-file-export"></i> 生成输出
        </button>

        <div id="generate-status" style="margin-top: var(--space-sm);"></div>
        <div id="generate-result" style="display: none; margin-top: var(--space-md);">
          <div class="success-banner">
            <i class="fa-solid fa-circle-check"></i> 生成成功
          </div>
          <div style="margin: var(--space-sm) 0;">
            <a id="output-link" class="btn" href="#" target="_blank" style="display: none;"><i class="fa-solid fa-eye"></i> 在新标签打开</a>
            <a id="pdf-link" class="btn" href="#" target="_blank" style="display: none; margin-left: var(--space-2xs);"><i class="fa-solid fa-file-pdf"></i> 下载 PDF</a>
          </div>
          <p style="font-size: var(--text-xs); color: var(--text-muted); margin: var(--space-xs) 0;">页面预览：</p>
          <iframe
            id="output-frame"
            title="生成输出预览"
            style="width: 100%; height: 600px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface);"
          ></iframe>
        </div>
      </div>

      {html`
<script>
const TEMPLATE_DESC = {
  modern: ${JSON.stringify(TEMPLATE_OPTIONS[0].hint)},
  generation: ${JSON.stringify(TEMPLATE_OPTIONS[1].hint)},
};

function updateTemplateHint() {
  const sel = document.getElementById('template-select');
  const hint = document.getElementById('template-hint');
  if (sel.disabled) {
    hint.textContent = '仅生成 PDF：使用固定书册版式（封面 + 族人名录）';
  } else {
    hint.textContent = TEMPLATE_DESC[sel.value] || '';
  }
}

function updateFormat() {
  const fmt = (document.querySelector('input[name="format"]:checked') || {}).value;
  const sel = document.getElementById('template-select');
  sel.disabled = fmt === 'pdf';
  updateTemplateHint();
}

async function generateOutput() {
  const btn = document.querySelector('#generate-status').previousElementSibling;
  const status = document.getElementById('generate-status');
  const result = document.getElementById('generate-result');
  const link = document.getElementById('output-link');
  const pdfLink = document.getElementById('pdf-link');
  const frame = document.getElementById('output-frame');
  btn.disabled = true;
  status.innerHTML = '<div class="loading-state" style="padding: var(--space-sm);"><div class="spinner"></div><p>正在生成…</p></div>';
  result.style.display = 'none';
  link.style.display = 'none';
  pdfLink.style.display = 'none';
  frame.src = '';
  try {
    const template = document.getElementById('template-select').value;
    const format = document.querySelector('input[name="format"]:checked').value;
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template, format }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    status.innerHTML = '';
    result.style.display = 'block';
    if (format === 'pdf') {
      frame.src = '/output/genealogy.pdf';
      pdfLink.style.display = '';
      pdfLink.href = '/output/genealogy.pdf';
    } else {
      frame.src = '/output/index.html';
      link.style.display = '';
      link.href = '/output/index.html';
      if (format === 'both') {
        pdfLink.style.display = '';
        pdfLink.href = '/output/genealogy.pdf';
      }
    }
  } catch (err) {
    status.innerHTML = '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> 生成失败: ' + err.message + '</div>';
  } finally {
    btn.disabled = false;
  }
}

updateFormat();
</script>
      `}
    </Layout>
  );
}