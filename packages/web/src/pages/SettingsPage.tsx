/** @jsxImportSource hono/jsx */
/**
 * Settings Page — edit project metadata and manage project.
 *
 * Client-side: fetches /api/project for current values,
 * uses PUT /api/project for updates, DELETE /api/project for delete.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";

export default function SettingsPage() {
  if (!getProjectPath()) {
    return (
      <Layout title="设置" currentPage="settings">
        <div class="empty-state"><i class="fa-solid fa-gear"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  return (
    <Layout title="设置" currentPage="settings">
      <div class="page-header">
        <h1>设置</h1>
      </div>

      <div class="card" style="max-width: 500px; margin-bottom: var(--sa-space-md);">
        <h3>项目信息</h3>
        <div class="field">
          <label>项目名称</label>
          <input type="text" id="settings-name" class="field" style="margin-bottom: var(--sa-space-sm);" />
          <p class="field-hint" style="margin-bottom: var(--sa-space-sm);">项目/目录标识，仅供内部识别</p>
        </div>
        <div class="field">
          <label>封面谱题 <span class="tag-planned" style="vertical-align: middle;">可选</span></label>
          <input type="text" id="settings-title" class="field" style="margin-bottom: var(--sa-space-sm);" placeholder="如：张氏族谱" />
          <p class="field-hint" style="margin-bottom: var(--sa-space-sm);">PDF 封面与页面标题所用书名；留空则使用项目名称</p>
        </div>
        <div class="field">
          <label>项目描述</label>
          <textarea id="settings-desc" class="field" rows={3} style="margin-bottom: var(--sa-space-sm);"></textarea>
        </div>
        <div id="settings-error" class="error-banner" style="display: none; margin-bottom: var(--sa-space-sm);"></div>
        <div id="settings-success" class="success-banner" style="display: none; margin-bottom: var(--sa-space-sm);"></div>
        <button class="btn btn-primary" onclick="saveSettings()">
          <i class="fa-solid fa-floppy-disk"></i> 保存设置
        </button>
      </div>

      <div class="card" style="max-width: 500px; border-color: var(--sa-danger-border);">
        <h3 style="color: var(--sa-danger);">危险操作</h3>
        <p style="color: var(--sa-text-secondary); font-size: var(--sa-text-sm); margin-bottom: var(--sa-space-sm);">
          删除项目将永久移除所有数据，此操作不可撤销。
        </p>
        <button class="btn btn-ghost" style="color: var(--sa-danger); border-color: var(--sa-danger);" onclick="deleteProject()">
          <i class="fa-solid fa-trash-can"></i> 删除项目
        </button>
      </div>

      {html`
<script>
async function loadSettings() {
  try {
    const res = await fetch('/api/project');
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    document.getElementById('settings-name').value = data.name || '';
    document.getElementById('settings-title').value = data.title || '';
    document.getElementById('settings-desc').value = data.description || '';
  } catch (err) {
    document.getElementById('settings-error').style.display = 'block';
    document.getElementById('settings-error').textContent = '加载失败: ' + err.message;
  }
}

async function saveSettings() {
  const name = document.getElementById('settings-name').value.trim();
  const title = document.getElementById('settings-title').value.trim();
  const description = document.getElementById('settings-desc').value.trim();
  const errEl = document.getElementById('settings-error');
  const successEl = document.getElementById('settings-success');
  errEl.style.display = 'none';
  successEl.style.display = 'none';
  if (!name) { errEl.style.display = 'block'; errEl.textContent = '项目名称不能为空'; return; }
  try {
    const res = await fetch('/api/project', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, description: description || undefined, title: title || undefined }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    successEl.style.display = 'block';
    successEl.textContent = '设置已保存';
  } catch (err) {
    errEl.style.display = 'block';
    errEl.textContent = '保存失败: ' + err.message;
  }
}

async function deleteProject() {
  if (!confirm('确定删除整个项目？此操作不可撤销！')) return;
  if (!confirm('再次确认：删除项目将移除所有数据？')) return;
  try {
    const res = await fetch('/api/project', {
      method: 'DELETE',
      headers: { 'X-Confirm-Delete': 'true' },
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    window.location.href = '/init';
  } catch (err) {
    alert('删除失败: ' + err.message);
  }
}

loadSettings();
</script>
      `}
    </Layout>
  );
}
