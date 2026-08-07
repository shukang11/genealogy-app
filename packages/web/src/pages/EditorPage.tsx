/** @jsxImportSource hono/jsx */
/**
 * Editor Page — structured generation editor with three tabs.
 *
 * Tabs: 浏览 (generation → per-person edit form incl. photos), 新增族人, 登记关系.
 * All writes go through core-backed endpoints (/api/editor/*, /api/resources).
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
  .file-list { list-style: none; padding: 0; margin: 0; }
  .file-list li { padding: var(--space-2xs) var(--space-sm); cursor: pointer; border-radius: var(--radius-sm); }
  .file-list li:hover { background: var(--hover-bg); }
  .file-list li.active { background: var(--accent-bg); color: var(--accent); }
  .person-card { border: 1px solid var(--border-mid); border-radius: var(--radius-sm); padding: var(--space-sm); margin-bottom: var(--space-sm); }
  .person-card h4 { margin: 0 0 var(--space-sm); font-size: var(--text-sm); color: var(--text); }
  .person-card .row { display: flex; gap: var(--space-sm); flex-wrap: wrap; margin-bottom: var(--space-sm); }
  .person-card .field { flex: 1; min-width: 140px; margin-bottom: 0; }
  .photo-thumb { width: 64px; height: 64px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid var(--border-mid); }
  .photo-item { display: inline-flex; flex-direction: column; align-items: center; gap: var(--space-2xs); margin-right: var(--space-sm); }
  .photo-item button { font-size: var(--text-xs); }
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
                <li><i class="fa-regular fa-spinner fa-spin"></i> 加载中…</li>
              </ul>
            </div>
            <div>
              <div id="editor-toolbar" style="display: none; justify-content: space-between; align-items: center; margin-bottom: var(--space-sm);">
                <h3 id="gen-title" style="margin: 0; font-size: var(--text-base);"></h3>
                <div style="display: flex; gap: var(--space-2xs); align-items: center;">
                  <span id="save-status" style="color: var(--text-muted); font-size: var(--text-sm);"></span>
                  <button class="btn btn-sm btn-primary" onclick="saveGeneration()"><i class="fa-regular fa-floppy-disk"></i> 保存</button>
                </div>
              </div>
              <div id="editor-form"><div class="empty-state"><p>从左侧选择一个世代进行编辑</p></div></div>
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
let currentGenNumber = null;
let generationData = null;
// Resources queued for physical deletion once the generation is saved
// (the on-disk reference must be gone before DELETE /api/resources succeeds).
let pendingDeletes = [];

function stripResourcePrefix(f) {
  if (f.indexOf('resources/') === 0) return f.slice('resources/'.length);
  return f;
}

async function loadFileList() {
  try {
    const res = await fetch('/api/editor/list');
    const files = await res.json();
    const list = document.getElementById('file-list');
    if (files.length === 0) {
      list.innerHTML = '<li style="color: var(--text-muted);">暂无世代</li>';
      return;
    }
    list.innerHTML = files.map(function(f) {
      return '<li onclick="loadGeneration(' + f.number + ')" data-gen="' + f.number + '"><i class="fa-regular fa-file-lines"></i> ' + f.name + ' <span style="color:var(--text-muted);font-size:var(--text-xs);">(' + f.personCount + '人)</span></li>';
    }).join('');
  } catch (err) {
    document.getElementById('file-list').innerHTML = '<li style="color: var(--error);">加载失败: ' + err.message + '</li>';
  }
}

async function loadGeneration(num) {
  document.querySelectorAll('#file-list li').forEach(function(li) { li.classList.remove('active'); });
  var li = document.querySelector('#file-list li[data-gen="' + num + '"]');
  if (li) li.classList.add('active');

  try {
    const res = await fetch('/api/editor/file?gen=' + num);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    currentGenNumber = data.number;
    generationData = data.generation;
    document.getElementById('editor-toolbar').style.display = 'flex';
    document.getElementById('gen-title').textContent = generationData.generationName + ' (第' + generationData.number + '世)';
    renderPersonForm();
  } catch (err) {
    document.getElementById('editor-form').innerHTML = '<div class="error-banner">加载失败: ' + err.message + '</div>';
  }
}

function esc(s) { if (s == null) return ''; return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function renderPersonForm() {
  const persons = generationData.persons || [];
  let htmlStr = '';
  if (persons.length === 0) {
    htmlStr = '<div class="empty-state"><p>该世代暂无族人</p></div>';
  } else {
    htmlStr = persons.map(function(p, i) {
      const genderOpts = '<option value="">—</option>' +
        '<option value="male"' + (p.gender === 'male' ? ' selected' : '') + '>男</option>' +
        '<option value="female"' + (p.gender === 'female' ? ' selected' : '') + '>女</option>';
      return '<div class="person-card" id="person-card-' + i + '">' +
        '<h4>' + esc(p.id) + '</h4>' +
        '<div class="row">' +
        '<div class="field"><label>姓名</label><input type="text" class="field" data-field="name" value="' + esc(p.name) + '"></div>' +
        '<div class="field"><label>字</label><input type="text" class="field" data-field="courtesy_name" value="' + esc(p.courtesy_name || '') + '"></div>' +
        '<div class="field"><label>性别</label><select class="field" data-field="gender">' + genderOpts + '</select></div>' +
        '<div class="field"><label>出生年</label><input type="number" class="field" data-field="birth_year" value="' + esc(p.birth_year ?? '') + '"></div>' +
        '<div class="field"><label>逝世年</label><input type="number" class="field" data-field="death_year" value="' + esc(p.death_year ?? '') + '"></div>' +
        '</div>' +
        '<div class="field" style="margin-bottom:var(--space-sm);"><label>生平</label><textarea class="field" data-field="story" rows="2">' + esc(p.story || '') + '</textarea></div>' +
        '<div class="field"><label>照片</label>' +
        '<div id="photos-' + i + '"></div>' +
        '<input type="file" accept="image/*" onchange="uploadPhoto(' + i + ', this)">' +
        '</div>' +
        '</div>';
    }).join('');
  }
  document.getElementById('editor-form').innerHTML = htmlStr;
  persons.forEach(function(_, i) { renderPhotos(i); });
}

function renderPhotos(i) {
  const person = generationData.persons[i];
  const photos = person.photos || [];
  const container = document.getElementById('photos-' + i);
  if (!container) return;
  if (photos.length === 0) {
    container.innerHTML = '<span style="color:var(--text-muted);font-size:var(--text-sm);">未配置照片</span>';
    return;
  }
  container.innerHTML = photos.map(function(ph) {
    var name = stripResourcePrefix(ph);
    // JSON.stringify embeds the name as a JS string literal, safe for onclick.
    var arg = JSON.stringify(name);
    return '<span class="photo-item"><img class="photo-thumb" src="/project-resources/' + encodeURIComponent(name) + '" alt="照片">' +
      '<button class="btn btn-xs btn-ghost" onclick="removePhoto(' + i + ',' + arg + ')"><i class="fa-regular fa-trash-can"></i> 移除</button></span>';
  }).join('');
}

async function uploadPhoto(idx, input) {
  const file = input.files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append('file', file);
  try {
    const res = await fetch('/api/resources', { method: 'POST', body: fd });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const person = generationData.persons[idx];
    if (!person.photos) person.photos = [];
    person.photos.push(data.path);
    renderPhotos(idx);
    input.value = '';
  } catch (err) {
    alert('上传失败: ' + err.message);
  }
}

async function removePhoto(idx, name) {
  try {
    const refRes = await fetch('/api/resources/references?name=' + encodeURIComponent(name));
    const refData = await refRes.json();
    const refs = refData.count || 0;
    if (refs > 0 && !confirm('该图片被 ' + refs + ' 处引用，删除引用后图片文件将被永久移除。确定删除？')) return;
    const person = generationData.persons[idx];
    person.photos = (person.photos || []).filter(function(p) {
      return stripResourcePrefix(p) !== name;
    });
    if (refs > 0) {
      // The reference still exists on disk until save; queue the physical
      // delete to run after saveGeneration persists the removal.
      pendingDeletes.push(name);
    } else {
      // No on-disk reference — the file is already orphaned; delete now.
      const delRes = await fetch('/api/resources/' + encodeURIComponent(name), { method: 'DELETE' });
      if (delRes.status !== 200 && delRes.status !== 404) {
        throw new Error('删除文件失败 (' + delRes.status + ')');
      }
    }
    renderPhotos(idx);
  } catch (err) {
    alert('移除失败: ' + err.message);
  }
}

async function saveGeneration() {
  if (!generationData) return;
  const persons = generationData.persons || [];
  document.querySelectorAll('#editor-form .person-card').forEach(function(card) {
    const idx = parseInt(card.id.replace('person-card-', ''), 10);
    const p = persons[idx];
    if (!p) return;
    card.querySelectorAll('[data-field]').forEach(function(el) {
      const field = el.getAttribute('data-field');
      if (el.tagName === 'SELECT') {
        p[field] = el.value || undefined;
      } else if (el.tagName === 'TEXTAREA') {
        p[field] = el.value || undefined;
      } else if (el.type === 'number') {
        p[field] = el.value !== '' ? Number(el.value) : undefined;
      } else {
        p[field] = el.value || undefined;
      }
    });
  });
  const status = document.getElementById('save-status');
  status.textContent = '保存中...';
  try {
    const res = await fetch('/api/editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ number: currentGenNumber, generation: generationData }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    status.textContent = '✅ 已保存';
    if (pendingDeletes.length > 0) {
      const outcomes = await Promise.all(pendingDeletes.map(async function(name) {
        const r = await fetch('/api/resources/' + encodeURIComponent(name), { method: 'DELETE' });
        return { name: name, status: r.status };
      }));
      pendingDeletes = [];
      const failed = outcomes.filter(function(o) { return o.status >= 400; });
      if (failed.length > 0) {
        status.textContent = '✅ 已保存，但 ' + failed.length + ' 张图片仍被其他世代引用，未删除';
      }
    }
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
