/** @jsxImportSource hono/jsx */
/**
 * Generate Output Page — compile genealogy data to publishable HTML.
 *
 * Client-side: select template, click generate, view output link.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";

export default function GenerateOutputPage() {
  if (!getProjectPath()) {
    return (
      <Layout title="生成输出" currentPage="generate">
        <div class="empty-state"><i class="fa-regular fa-file-export"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  return (
    <Layout title="生成输出" currentPage="generate">
      <div class="page-header">
        <h1>生成输出</h1>
      </div>

      <div class="card" style="max-width: 500px;">
        <p style="color: var(--text-secondary); margin-bottom: var(--space-md);">
          选择输出模板并生成 HTML 家谱网站。生成完成后可预览或下载。
        </p>

        <div style="margin-bottom: var(--space-md);">
          <label style="display: block; font-size: var(--text-sm); font-weight: 500; margin-bottom: var(--space-2xs);">输出模板</label>
          <select id="template-select" class="field" style="max-width: 300px;">
            <option value="modern">现代风格 (modern)</option>
            <option value="generation">传统世代风格 (generation)</option>
          </select>
        </div>

        <button class="btn btn-primary" onclick="generateOutput()">
          <i class="fa-regular fa-file-export"></i> 生成输出
        </button>

        <div id="generate-status" style="margin-top: var(--space-sm);"></div>
        <div id="generate-result" style="display: none; margin-top: var(--space-md);">
          <div class="success-banner">
            <i class="fa-regular fa-check-circle"></i> HTML 生成成功
          </div>
          <div style="margin-top: var(--space-sm);">
            <a id="output-link" class="btn" href="#" target="_blank"><i class="fa-regular fa-eye"></i> 预览输出</a>
          </div>
        </div>
      </div>

      {html`
<script>
async function generateOutput() {
  const btn = document.querySelector('#generate-status').previousElementSibling;
  const status = document.getElementById('generate-status');
  const result = document.getElementById('generate-result');
  const link = document.getElementById('output-link');
  btn.disabled = true;
  status.innerHTML = '<div class="loading-state" style="padding: var(--space-sm);"><div class="spinner"></div><p>正在生成…</p></div>';
  result.style.display = 'none';
  try {
    const res = await fetch('/api/generate', { method: 'POST' });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    status.innerHTML = '';
    result.style.display = 'block';
    link.href = '/output/index.html';
  } catch (err) {
    status.innerHTML = '<div class="error-banner"><i class="fa-regular fa-circle-exclamation"></i> 生成失败: ' + err.message + '</div>';
  } finally {
    btn.disabled = false;
  }
}
</script>
      `}
    </Layout>
  );
}
