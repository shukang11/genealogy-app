/** @jsxImportSource hono/jsx */
/**
 * Editor Page — structured generation editor with two tabs.
 *
 * Tabs: 新增族人, 登记关系.
 * All writes go through core-backed endpoints (/api/editor/*).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";

export default function EditorPage() {
  return (
    <Layout title="编辑" currentPage="editor" extraHead={`
<style>
  #editor-app { display: flex; flex-direction: column; height: 100%; }
  .editor-tabs { display: flex; gap: 0; border-bottom: 1px solid var(--border-mid); margin-bottom: var(--space-md); }
  .editor-tab { padding: var(--space-sm) var(--space-md); border: none; background: transparent; cursor: pointer; font-family: var(--font); font-size: var(--text-sm); color: var(--text-secondary); border-bottom: 2px solid transparent; }
  .editor-tab.active { color: var(--accent); border-bottom-color: var(--accent); }
  .editor-pane { display: none; }
  .editor-pane.active { display: block; }
  .form-section { margin-bottom: var(--space-md); }
</style>
    `}>
      <div id="editor-app">
        <div class="editor-tabs">
          <button class="editor-tab active" onclick="switchTab('add')">新增族人</button>
          <button class="editor-tab" onclick="switchTab('relation')">登记关系</button>
        </div>

        <div id="pane-add" class="editor-pane active">
          <div class="card" style="max-width: 500px;">
            <h3>新增族人</h3>
            <p style="color: var(--text-muted); font-size: var(--text-sm); margin-bottom: var(--space-md);">添加一位族人到指定世代</p>
            <div class="form-section">
              <div class="field">
                <label>世代</label>
                <select id="add-gen" class="field" style="margin-bottom: var(--space-sm);"></select>
              </div>
              <div class="field">
                <label>姓名 <span style="color: var(--error);">*</span></label>
                <input type="text" id="add-name" class="field" style="margin-bottom: var(--space-sm);" />
              </div>
              <div class="field">
                <label>字</label>
                <input type="text" id="add-zi" class="field" style="margin-bottom: var(--space-sm);" />
              </div>
              <div class="field">
                <label>性别</label>
                <select id="add-gender" class="field" style="margin-bottom: var(--space-sm);">
                  <option value="">—</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
              </div>
              <div class="field">
                <label>出生年</label>
                <input type="text" id="add-birth" class="field" style="margin-bottom: var(--space-sm);" />
              </div>
              <div class="field">
                <label>逝世年</label>
                <input type="text" id="add-death" class="field" style="margin-bottom: var(--space-sm);" />
              </div>
              <div id="add-error" class="error-banner" style="display: none; margin-bottom: var(--space-sm);"></div>
              <button class="btn btn-primary" onclick="addPerson()"><i class="fa-solid fa-user-plus"></i> 添加</button>
            </div>
          </div>
        </div>

        <div id="pane-relation" class="editor-pane">
          <div class="card" style="max-width: 500px;">
            <h3>登记关系</h3>
            <p style="color: var(--text-muted); font-size: var(--text-sm); margin-bottom: var(--space-md);">在两个族人之间建立关系</p>
            <div class="form-section">
              <div class="field">
                <label>关系类型</label>
                <select id="rel-type" class="field" style="margin-bottom: var(--space-sm);">
                  <option value="parent_child">亲子</option>
                  <option value="spouse">配偶</option>
                  <option value="sibling">兄弟姐妹</option>
                </select>
              </div>
              <div class="field">
                <label>族人 A</label>
                <input type="text" id="rel-a" class="field" placeholder="输入 ID" style="margin-bottom: var(--space-sm);" />
              </div>
              <div class="field">
                <label>族人 B</label>
                <input type="text" id="rel-b" class="field" placeholder="输入 ID" style="margin-bottom: var(--space-sm);" />
              </div>
              <div id="rel-error" class="error-banner" style="display: none; margin-bottom: var(--space-sm);"></div>
              <button class="btn btn-primary" onclick="addRelation()"><i class="fa-solid fa-link"></i> 添加关系</button>
            </div>
          </div>
        </div>
      </div>

      {html`
<script>
function switchTab(name) {
  document.querySelectorAll('.editor-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.editor-pane').forEach(function(p) { p.classList.remove('active'); });
  document.querySelector('.editor-tab[onclick*="' + name + '"]').classList.add('active');
  document.getElementById('pane-' + name).classList.add('active');
  loadGenerationsForForm();
}

async function loadGenerationsForForm() {
  try {
    const res = await fetch('/api/generations');
    const gens = await res.json();
    var htmlOpts = '<option value="">选择世代</option>';
    gens.forEach(function(g) { htmlOpts += '<option value="' + g.number + '">' + g.name + '</option>'; });
    document.getElementById('add-gen').innerHTML = htmlOpts;
  } catch {}
}

async function addPerson() {
  const gen = document.getElementById('add-gen').value;
  const name = document.getElementById('add-name').value.trim();
  const zi = document.getElementById('add-zi').value.trim();
  const gender = document.getElementById('add-gender').value;
  const birth = document.getElementById('add-birth').value.trim();
  const death = document.getElementById('add-death').value.trim();
  const errEl = document.getElementById('add-error');
  if (!gen || !name) { errEl.style.display = 'block'; errEl.textContent = '请选择世代并输入姓名'; return; }
  errEl.style.display = 'none';
  try {
    const res = await fetch('/api/editor/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        generation: parseInt(gen, 10), name: name, courtesy_name: zi || undefined,
        gender: gender || undefined,
        birth_year: birth !== '' ? Number(birth) : undefined,
        death_year: death !== '' ? Number(death) : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '添加失败');
    alert('添加成功');
    document.getElementById('add-name').value = '';
    document.getElementById('add-zi').value = '';
    document.getElementById('add-birth').value = '';
    document.getElementById('add-death').value = '';
  } catch (err) {
    errEl.style.display = 'block';
    errEl.textContent = '添加失败: ' + err.message;
  }
}

async function addRelation() {
  const type = document.getElementById('rel-type').value;
  const a = document.getElementById('rel-a').value.trim();
  const b = document.getElementById('rel-b').value.trim();
  const errEl = document.getElementById('rel-error');
  if (!a || !b) { errEl.style.display = 'block'; errEl.textContent = '请输入两个族人的 ID'; return; }
  errEl.style.display = 'none';
  try {
    const res = await fetch('/api/editor/relation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: type, person1: a, person2: b }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '添加失败');
    alert('关系添加成功');
  } catch (err) {
    errEl.style.display = 'block';
    errEl.textContent = '添加失败: ' + err.message;
  }
}

loadGenerationsForForm();
</script>
      `}
    </Layout>
  );
}
