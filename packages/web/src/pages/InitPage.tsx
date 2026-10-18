/** @jsxImportSource hono/jsx */
/**
 * Init Page — project creation form (no sidebar, full-screen card).
 *
 * Only shown when no project is loaded. Creates project via POST /api/project/init.
 */

import { html } from "hono/html";

export default function InitPage() {
  return (
    <>
      {"<!DOCTYPE html>"}
      <html lang="zh-CN">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>创建项目 — 样例</title>
          <link rel="stylesheet" href="/assets/tokens.css" />
          <link rel="stylesheet" href="/assets/shared.css" />
          <link rel="stylesheet" href="/assets/vendor/fontawesome/css/all.min.css" />
          <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📜</text></svg>" />
          {html`<style>
            .init-wrapper { display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: var(--sa-space-md); }
          </style>`}
        </head>
        <body>
          <div class="init-wrapper">
            <div class="card" style="max-width: 440px; width: 100%; padding: var(--sa-space-xl);">
              <div style="text-align: center; margin-bottom: var(--sa-space-lg);">
                <h1 style="font-size: var(--sa-text-xl); margin: 0;">
                  <i class="fa-regular fa-pen-to-square" style="color: var(--sa-primary);"></i>
                  样例
                </h1>
                <p style="color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin-top: var(--sa-space-2xs);">家谱管理系统</p>
              </div>

              <div id="init-form">
                <div class="field">
                  <label>项目名称 <span style="color: var(--sa-danger);">*</span></label>
                  <input type="text" id="init-name" placeholder="如 张氏族谱" style="font-family: var(--sa-font);" />
                </div>
                <div class="field">
                  <label>项目描述</label>
                  <textarea id="init-desc" rows={2} placeholder="可选的项目描述" style="font-family: var(--sa-font);"></textarea>
                </div>
                <p style="color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin-bottom: var(--sa-space-md);">
                  创建后将自动生成第 1 世代（gen01），可直接添加始祖。
                </p>
                <div id="init-error" class="error-banner" style="display: none; margin-bottom: var(--sa-space-md);">
                  <i class="fa-solid fa-circle-exclamation"></i> <span id="init-error-msg"></span>
                </div>
                <div style="display: flex; gap: var(--sa-space-sm);">
                  <button class="btn btn-primary" onclick="createProject()" style="flex: 1;">
                    <i class="fa-solid fa-plus"></i> 创建项目
                  </button>
                </div>
              </div>

              <div id="init-loading" class="loading-state" style="display: none;">
                <div class="spinner"></div>
                <p>正在创建项目…</p>
              </div>
            </div>
          </div>

          {html`<script src="/assets/main.js"></script>`}
          {html`<script>
async function createProject() {
  const name = document.getElementById('init-name').value.trim();
  const description = document.getElementById('init-desc').value.trim();
  const errorEl = document.getElementById('init-error');
  const errorMsg = document.getElementById('init-error-msg');
  const form = document.getElementById('init-form');
  const loading = document.getElementById('init-loading');
  if (!name) { alert('请输入项目名称'); return; }
  errorEl.style.display = 'none';
  form.style.display = 'none';
  loading.style.display = 'flex';
  try {
    const res = await fetch('/api/project/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, description: description || undefined }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '创建失败');
    window.location.href = '/';
  } catch (err) {
    loading.style.display = 'none';
    form.style.display = 'block';
    errorEl.style.display = 'flex';
    errorMsg.textContent = '创建失败: ' + err.message;
  }
}
</script>`}
        </body>
      </html>
    </>
  );
}
