/** @jsxImportSource hono/jsx */
/**
 * Generation Manager Page — manage TOML generations (add/view/delete).
 *
 * Client-side: fetches /api/generations/detail, renders cards.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";

export default function GenerationMgrPage() {
  if (!getProjectPath()) {
    return (
      <Layout title="世代管理" currentPage="generations">
        <div class="empty-state"><i class="fa-solid fa-layer-group"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  return (
    <Layout title="世代管理" currentPage="generations">
      <div class="page-header">
        <h1>世代管理</h1>
      </div>

      <div id="gen-mgr-root">
        <div class="loading-state" id="gen-loading">
          <div class="spinner"></div>
          <p>加载世代数据…</p>
        </div>
        <div id="gen-list" style="display: none;"></div>

        <div class="card" style="margin-top: var(--space-md);">
          <h3>新增世代</h3>
          <div style="display: flex; gap: var(--space-sm); flex-wrap: wrap;">
            <div class="field" style="flex: 0 0 120px; margin-bottom: 0;">
              <label style="font-size: var(--text-sm);">世数</label>
              <input type="number" id="new-gen-number" class="field" min="1" />
            </div>
            <div class="field" style="flex: 1; min-width: 160px; margin-bottom: 0;">
              <label style="font-size: var(--text-sm);">名称</label>
              <input type="text" id="new-gen-name" class="field" placeholder="如 始迁祖" />
            </div>
            <div class="field" style="flex: 0 0 100px; margin-bottom: 0;">
              <label style="font-size: var(--text-sm);">字辈</label>
              <input type="text" id="new-gen-char" class="field" placeholder="如 永" maxlength={1} />
            </div>
            <div style="display: flex; align-items: flex-end;">
              <button class="btn btn-primary" onclick="addGeneration()">
                <i class="fa-solid fa-plus"></i> 添加
              </button>
            </div>
          </div>
          <div id="gen-add-error" class="error-banner" style="display: none; margin-top: var(--space-sm);"></div>
        </div>
      </div>

      {html`
<script>
async function loadGenerations() {
  try {
    const res = await fetch('/api/generations/detail');
    const gens = await res.json();
    document.getElementById('gen-loading').style.display = 'none';
    const list = document.getElementById('gen-list');
    list.style.display = 'block';
    if (gens.length === 0) {
      list.innerHTML = '<div class="empty-state"><i class="fa-solid fa-layer-group"></i><p>暂无世代</p></div>';
      return;
    }
    list.innerHTML = '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--space-sm);">' +
      gens.map(function(g) {
        const canDelete = g.personCount === 0 && g.number !== 1;
        return '<div class="card" style="position: relative;">' +
          '<div style="display: flex; justify-content: space-between; align-items: flex-start;">' +
          '<div><h3 style="margin: 0;">' + esc(g.generationName || ('第' + g.number + '世')) + '</h3>' +
          '<p style="color: var(--text-muted); font-size: var(--text-sm); margin-top: var(--space-2xs);">' + g.dirName + '</p></div>' +
          (g.character ? '<span class="chip">字辈: ' + esc(g.character) + '</span>' : '') +
          '</div>' +
          '<div style="display: flex; gap: var(--space-sm); margin-top: var(--space-sm);">' +
          '<span class="tag">族人: ' + g.personCount + '</span>' +
          '<span class="tag">关系: ' + g.relationshipCount + '</span>' +
          '</div>' +
          (canDelete ? '<button class="btn btn-sm btn-ghost" style="position: absolute; top: var(--space-sm); right: var(--space-sm); color: var(--error);" onclick="deleteGen(' + g.number + ')"><i class="fa-solid fa-trash-can"></i></button>' : '') +
          '</div>';
      }).join('') +
      '</div>';
  } catch (err) {
    document.getElementById('gen-loading').innerHTML = '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> 加载失败: ' + esc(err.message) + '</div>';
  }
}

async function addGeneration() {
  const number = parseInt(document.getElementById('new-gen-number').value);
  const name = document.getElementById('new-gen-name').value.trim();
  const character = document.getElementById('new-gen-char').value.trim();
  const errEl = document.getElementById('gen-add-error');
  if (!number || number < 1) { errEl.style.display = 'block'; errEl.textContent = '请输入有效的世数'; return; }
  errEl.style.display = 'none';
  try {
    const res = await fetch('/api/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number: number, name: name || undefined, character: character || undefined }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    document.getElementById('new-gen-number').value = '';
    document.getElementById('new-gen-name').value = '';
    document.getElementById('new-gen-char').value = '';
    loadGenerations();
  } catch (err) {
    errEl.style.display = 'block';
    errEl.textContent = '添加失败: ' + err.message;
  }
}

async function deleteGen(num) {
  if (!confirm('确定删除此世代？')) return;
  try {
    const res = await fetch('/api/generations/' + num, { method: 'DELETE' });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    loadGenerations();
  } catch (err) {
    alert('删除失败: ' + err.message);
  }
}

function esc(s) { if (!s) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

loadGenerations();
</script>
      `}
    </Layout>
  );
}
