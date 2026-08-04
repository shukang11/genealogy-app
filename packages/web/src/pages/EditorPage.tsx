/**
 * Editor Page — TOML file editor with three-tab interface.
 *
 * Tabs: 浏览 (TOML file tree + content), 新增族人 (form), 登记关系 (form).
 * Uses textarea for TOML content editing (consistent with prototype).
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
  #editor-content { width: 100%; min-height: 400px; font-family: var(--font-mono, 'Courier New', monospace); font-size: 13px; padding: var(--space-sm); border: 1px solid var(--border-mid); border-radius: var(--radius-sm); resize: vertical; }
  .file-list { list-style: none; padding: 0; margin: 0; }
  .file-list li { padding: var(--space-2xs) var(--space-sm); cursor: pointer; border-radius: var(--radius-sm); }
  .file-list li:hover { background: var(--hover-bg); }
  .file-list li.active { background: var(--accent-bg); color: var(--accent); }
  .form-section { margin-bottom: var(--space-md); }
</style>
    `}>
      <div id="editor-app">
        <div class="editor-tabs">
          <button class="editor-tab active" onclick="switchTab('browse')">浏览</button>
          <button class="editor-tab" onclick="switchTab('add')">新增族人</button>
          <button class="editor-tab" onclick="switchTab('relation')">登记关系</button>
        </div>

        <div id="pane-browse" class="editor-pane active">
          <div style="display: grid; grid-template-columns: 240px 1fr; gap: var(--space-md);">
            <div class="card" style="padding: var(--space-sm);">
              <h3 style="font-size: var(--text-sm); margin-bottom: var(--space-sm);">世代文件</h3>
              <ul class="file-list" id="file-list">
                <li onclick="loadFile('')"><i class="fa-regular fa-spinner fa-spin"></i> 加载中…</li>
              </ul>
            </div>
            <div>
              <div id="editor-toolbar" style="display: flex; gap: var(--space-2xs); margin-bottom: var(--space-sm);">
                <button class="btn btn-sm btn-primary" onclick="saveFile()"><i class="fa-regular fa-floppy-disk"></i> 保存</button>
                <span id="save-status" style="color: var(--text-muted); font-size: var(--text-sm); align-self: center;"></span>
              </div>
              <textarea id="editor-content" placeholder="选择一个文件进行编辑"></textarea>
            </div>
          </div>
        </div>

        <div id="pane-add" class="editor-pane">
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
              <button class="btn btn-primary" onclick="addPerson()"><i class="fa-regular fa-user-plus"></i> 添加</button>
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
              <button class="btn btn-primary" onclick="addRelation()"><i class="fa-regular fa-link"></i> 添加关系</button>
            </div>
          </div>
        </div>
      </div>

      {html`
<script>
let currentFilePath = '';
let currentContent = '';

async function loadFileList() {
  try {
    const res = await fetch('/api/editor/list');
    const files = await res.json();
    const list = document.getElementById('file-list');
    if (files.length === 0) {
      list.innerHTML = '<li style="color: var(--text-muted);">暂无文件</li>';
      return;
    }
    list.innerHTML = files.map(function(f) {
      return '<li onclick="loadFile(' + JSON.stringify(f.path) + ')" data-path="' + f.path + '"><i class="fa-regular fa-file-lines"></i> ' + f.name + '</li>';
    }).join('');
  } catch (err) {
    document.getElementById('file-list').innerHTML = '<li style="color: var(--error);">加载失败: ' + err.message + '</li>';
  }
}

async function loadFile(path) {
  if (!path) return;
  document.querySelectorAll('#file-list li').forEach(function(li) { li.classList.remove('active'); });
  var li = document.querySelector('#file-list li[data-path="' + path.replace(/"/g, '&quot;') + '"]');
  if (li) li.classList.add('active');

  currentFilePath = path;
  try {
    const res = await fetch('/api/editor/file?path=' + encodeURIComponent(path));
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    currentContent = data.content;
    document.getElementById('editor-content').value = data.content;
    document.getElementById('save-status').textContent = '';
  } catch (err) {
    document.getElementById('editor-content').value = '// 加载失败: ' + err.message;
  }
}

async function saveFile() {
  if (!currentFilePath) return;
  const content = document.getElementById('editor-content').value;
  const status = document.getElementById('save-status');
  status.textContent = '保存中...';
  try {
    const res = await fetch('/api/editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: currentFilePath, content: content }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    status.textContent = '✅ 已保存';
    currentContent = content;
  } catch (err) {
    status.textContent = '❌ 保存失败: ' + err.message;
  }
}

function switchTab(name) {
  document.querySelectorAll('.editor-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.editor-pane').forEach(function(p) { p.classList.remove('active'); });
  document.querySelector('.editor-tab[onclick*="' + name + '"]').classList.add('active');
  document.getElementById('pane-' + name).classList.add('active');
  if (name === 'add' || name === 'relation') loadGenerationsForForm();
}

async function loadGenerationsForForm() {
  try {
    const res = await fetch('/api/generations');
    const gens = await res.json();
    var html = '<option value="">选择世代</option>';
    gens.forEach(function(g) { html += '<option value="' + g.number + '">' + g.name + '</option>'; });
    document.getElementById('add-gen').innerHTML = html;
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
      body: JSON.stringify({ generation: parseInt(gen), name: name, courtesy_name: zi || undefined, gender: gender || undefined, birth_year: birth || undefined, death_year: death || undefined }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '添加失败');
    alert('添加成功');
    loadFileList();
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

loadFileList();
</script>
      `}
    </Layout>
  );
}
