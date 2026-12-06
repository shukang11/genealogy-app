/** @jsxImportSource hono/jsx */
/**
 * Validation Page — run validation and display results.
 *
 * Client-side: POST /api/validate on click, renders results table.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { IssueBanner } from "../components/IssueBanner";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";

export default function ValidationPage() {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="校验" currentPage="validation">
        <div class="empty-state"><i class="fa-regular fa-circle-check"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }
  // The validation page must stay usable even when the project fails to load —
  // that's precisely when you need to run validation. Stats are best-effort.
  const { project, issues } = loadProject();
  const counts = project
    ? `族人: ${project.getPersonCount()} · 世代: ${project.getGenerationCount()} · 关系: ${project.getRelationshipCount()}`
    : "族人: 无法统计（项目校验失败）";

  return (
    <Layout title="校验" currentPage="validation">
      <IssueBanner issues={issues} />
      <div class="page-header">
        <h1>校验</h1>
      </div>
      <div id="validation-root">
        <div class="card" style="margin-bottom: var(--sa-space-md);">
          <p style="color: var(--sa-text-secondary);">点击"运行校验"以检查数据完整性。</p>
          <p style="font-size: var(--sa-text-sm); color: var(--sa-text-muted); margin-top: var(--sa-space-sm);">
            {counts}
          </p>
        </div>
        <button class="btn btn-primary" onclick="runValidation()">
          <i class="fa-solid fa-play"></i> 运行校验
        </button>
        <div id="validation-results" style="margin-top: var(--sa-space-md);"></div>
      </div>

      {html`
<script>
async function runValidation() {
  const btn = document.querySelector('#validation-root .btn');
  const results = document.getElementById('validation-results');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 校验中...';
  try {
    const res = await fetch('/api/validate', { method: 'POST' });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const allResults = data.results || [];
    const errorCount = allResults.filter(function(r) { return r.type === 'error'; }).length;
    const warningCount = allResults.filter(function(r) { return r.type === 'warning'; }).length;
    if (window.GenTelemetry) {
      window.GenTelemetry.track('validation_run', {
        route: '/validation',
        type: 'validate',
        ok: errorCount === 0,
        payload: { errors: errorCount, warnings: warningCount },
      });
      window.GenTelemetry.flush();
    }
    let html = '<div class="card" style="margin-top: var(--sa-space-md);">';
    if (data.results && data.results.length > 0) {
      // ValidationResult.type is 'error' | 'warning' | 'info' (level is a
      // numeric 1/2/3 and must not be compared against strings).
      const errors = data.results.filter(function(r) { return r.type === 'error'; }).length;
      const warnings = data.results.filter(function(r) { return r.type === 'warning'; }).length;
      const infos = data.results.filter(function(r) { return r.type === 'info'; }).length;
      const allClear = errors === 0 && warnings === 0;
      if (allClear) {
        html += '<p style="color: var(--sa-success); font-weight: 600;"><i class="fa-solid fa-circle-check"></i> 校验通过，未发现问题</p>';
      } else {
        html += '<div style="margin-bottom: var(--sa-space-sm);">';
        if (errors > 0) html += '<span class="badge badge--danger"><i class="fa-solid fa-circle-xmark"></i> 错误: ' + errors + '</span> ';
        if (warnings > 0) html += '<span class="badge badge--warning"><i class="fa-solid fa-triangle-exclamation"></i> 警告: ' + warnings + '</span> ';
        if (infos > 0) html += '<span class="badge"><i class="fa-solid fa-circle-info"></i> 提示: ' + infos + '</span>';
        html += '</div>';
      }
      html += '<table class="data-table" style="margin-top: var(--sa-space-sm);"><thead><tr><th>级别</th><th>消息</th><th>路径</th></tr></thead><tbody>';
      data.results.forEach(function(r) {
        const icon = r.type === 'error'
          ? '<i class="fa-solid fa-circle-xmark" style="color: var(--sa-danger);"></i>'
          : r.type === 'warning'
            ? '<i class="fa-solid fa-triangle-exclamation" style="color: var(--sa-warning);"></i>'
            : '<i class="fa-solid fa-circle-info" style="color: var(--sa-text-secondary);"></i>';
        html += '<tr><td>' + icon + '</td><td>' + esc(r.message) + '</td><td style="font-size: var(--sa-text-sm); color: var(--sa-text-info);">' + (r.path ? esc(r.path) : '\u2014') + '</td></tr>';
      });
      html += '</tbody></table>';
    } else {
      html += '<p style="color: var(--sa-success); font-weight: 600;"><i class="fa-solid fa-circle-check"></i> 校验通过，未发现问题</p>';
    }
    html += '</div>';
    results.innerHTML = html;
  } catch (err) {
    if (window.GenTelemetry) {
      window.GenTelemetry.track('validation_run', {
        route: '/validation',
        type: 'validate',
        ok: false,
        payload: { errors: 1, warnings: 0 },
      });
      window.GenTelemetry.flush();
    }
    results.innerHTML = '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> 校验失败: ' + esc(err.message) + '</div>';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-play"></i> 运行校验';
  }
}
function esc(s) { if (!s) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
</script>
      `}
    </Layout>
  );
}
