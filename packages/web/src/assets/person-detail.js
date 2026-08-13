
let PERSON_ID = null;
let CURRENT_PERSON_ID = null;
let personMap = new Map();
let currentRelations = [];
let deletePhotosToRemove = [];
const stateEl = document.getElementById('detail-state');
if (stateEl) {
  PERSON_ID = stateEl.getAttribute('data-person-id') || null;
  CURRENT_PERSON_ID = PERSON_ID;
}

const REL_LABELS = { parent_child: '父母', spouse: '配偶', sibling: '兄弟', adoption: '收养', adoption_out: '出嗣' };

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function loadPersonsForDatalist() {
  try {
    const res = await fetch('/api/persons');
    const persons = await res.json();
    let htmlOpts = '';
    persons.forEach(function(p) {
      if (p.id === PERSON_ID) return;
      const m = String(p.id || '').match(/^(?:gen|geneal_)(\d+)_/);
      const genNum = m ? parseInt(m[1], 10) : '??';
      const label = '第' + genNum + '世 · ' + p.name + ' (' + p.id + ')';
      personMap.set(label, p.id);
      htmlOpts += '<option value="' + esc(label) + '"></option>';
    });
    document.getElementById('add-rel-persons-list').innerHTML = htmlOpts;
  } catch {}
}

function relCounterpartId(rel) {
  switch (rel.type) {
    case 'parent_child': return rel.parent === PERSON_ID ? (rel.child || '') : rel.parent;
    case 'spouse':
    case 'sibling': return rel.person1 === PERSON_ID ? rel.person2 : rel.person1;
    default: return '';
  }
}

// Show which person the counterpart input currently resolves to.
function updateAddRelCounterpartDisplay() {
  const display = document.getElementById('add-rel-counterpart-display');
  if (!display) return;
  const text = document.getElementById('add-rel-counterpart').value.trim();
  if (text === '') { display.textContent = ''; return; }
  display.textContent = personMap.get(text) ? '已选：' + text : '未匹配到有效族人，请从列表中选择';
}

async function loadRelationManager() {
  const list = document.getElementById('relation-list');
  if (!list) return;
  try {
    const res = await fetch('/api/persons/' + encodeURIComponent(PERSON_ID));
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '加载失败');
    const rels = data.relationships || [];
    currentRelations = rels;
    if (rels.length === 0) {
      list.innerHTML = '<p style="color: var(--text-muted); font-size: var(--text-sm); margin: 0;">未登记任何关系</p>';
      return;
    }
    let htmlStr = '';
    rels.forEach(function(rel, idx) {
      const counterpartId = relCounterpartId(rel);
      const counterpartName = personMap.get(counterpartId) || counterpartId;
      const label = REL_LABELS[rel.type] || rel.type;
      htmlStr += '<div style="display: flex; justify-content: space-between; align-items: center; padding: var(--space-2xs) 0; border-bottom: 1px solid var(--border-light);">' +
        '<span style="font-size: var(--text-sm);">' + esc(label) + ' — ' + esc(counterpartName) +
        ' <span style="color: var(--text-muted);">(' + esc(counterpartId) + ')</span></span>' +
        '<button class="btn btn-sm btn-ghost" style="color: var(--error);" onclick="deleteRelation(' + idx + ')">' +
        '<i class="fa-solid fa-trash-can"></i></button>' +
        '</div>';
    });
    list.innerHTML = htmlStr;
  } catch (err) {
    list.innerHTML = '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message) + '</div>';
  }
}

async function deleteRelation(idx) {
  const rel = currentRelations[idx];
  if (!rel) return;
  if (!confirm('确定删除此关系？')) return;
  const body = { type: rel.type };
  if (rel.type === 'parent_child') {
    body.parent = rel.parent;
    body.child = rel.child;
  } else {
    body.person1 = rel.person1;
    body.person2 = rel.person2;
  }
  try {
    const res = await fetch('/api/editor/relation', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '删除失败');
    await loadRelationManager();
  } catch (err) {
    alert('删除失败: ' + err.message);
  }
}

async function addRelationForPerson() {
  const errEl = document.getElementById('add-rel-error');
  const type = document.getElementById('add-rel-type').value;
  const text = document.getElementById('add-rel-counterpart').value.trim();
  if (!type) { errEl.textContent = '请选择关系类型'; errEl.style.display = 'block'; return; }
  const counterpartId = text !== '' ? personMap.get(text) : undefined;
  if (!counterpartId) { errEl.textContent = '对方族人无效，请从列表中选择'; errEl.style.display = 'block'; return; }
  errEl.style.display = 'none';

  const body = { type: type, notes: document.getElementById('add-rel-notes').value.trim() || undefined };
  if (type === 'parent_child') {
    const dirParent = document.querySelector('input[name="add-rel-direction"]:checked');
    if (dirParent && dirParent.value === 'parent') {
      body.person1 = PERSON_ID;
      body.person2 = counterpartId;
    } else {
      body.person1 = counterpartId;
      body.person2 = PERSON_ID;
    }
  } else {
    body.person1 = PERSON_ID;
    body.person2 = counterpartId;
  }
  try {
    const res = await fetch('/api/editor/relation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '添加失败');
    document.getElementById('add-rel-counterpart').value = '';
    document.getElementById('add-rel-counterpart-display').textContent = '';
    document.getElementById('add-rel-notes').value = '';
    await loadRelationManager();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
}

// ── delete dialog (duplicated from EditorPage; pages are self-contained) ──
function closeDeleteDialog() {
  const overlay = document.getElementById('delete-dialog');
  if (overlay) overlay.remove();
}

async function confirmDeletePerson() {
  closeDeleteDialog();
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.id = 'delete-dialog';
  overlay.innerHTML =
    '<div class="dialog-box wide">' +
      '<h3>确认删除</h3>' +
      '<div id="delete-dialog-body">' +
        '<div class="loading-state"><div class="spinner"></div><p>正在计算删除影响…</p></div>' +
      '</div>' +
      '<div class="dialog-actions" id="delete-dialog-actions" style="display: none;">' +
        '<button class="btn btn-ghost" onclick="closeDeleteDialog()">取消</button>' +
        '<button class="btn btn-danger" id="delete-confirm-btn" onclick="executeDelete()">确认删除</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  try {
    const res = await fetch('/api/persons/' + encodeURIComponent(CURRENT_PERSON_ID) + '/delete-info');
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '加载删除信息失败');
    renderDeleteInfo(data);
  } catch (err) {
    document.getElementById('delete-dialog-body').innerHTML =
      '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message) + '</div>';
    document.getElementById('delete-dialog-actions').style.display = 'flex';
    document.getElementById('delete-confirm-btn').disabled = true;
  }
}

function renderDeleteInfo(data) {
  deletePhotosToRemove = [];
  const body = document.getElementById('delete-dialog-body');
  let htmlStr = '<div style="max-height: 46vh; overflow-y: auto;">';

  htmlStr += '<p style="font-weight: 600; margin: 0 0 var(--space-2xs);">关系影响</p>';
  if (data.relations.length === 0) {
    htmlStr += '<p style="color: var(--text-muted); font-size: var(--text-sm); margin: 0;">未登记任何关系</p>';
  } else {
    const shown = data.relations.slice(0, 5);
    htmlStr += '<ul style="margin: 0; padding-left: var(--space-md); font-size: var(--text-sm);">';
    shown.forEach(function(r) {
      htmlStr += '<li>' + esc(r.label) + ' — ' + esc(r.counterpartName) + ' (' + esc(r.counterpartId) + ')</li>';
    });
    if (data.relations.length > 5) {
      htmlStr += '<li style="color: var(--text-muted);">…共 ' + data.relations.length + ' 条关系</li>';
    }
    htmlStr += '</ul>';
  }

  htmlStr += '<p style="font-weight: 600; margin: var(--space-sm) 0 var(--space-2xs);">后代影响</p>';
  if (data.descendantCount === 0) {
    htmlStr += '<p style="color: var(--success, #2e7d32); font-size: var(--text-sm); margin: 0;">无后代，仅影响本人</p>';
  } else {
    htmlStr += '<p style="color: var(--error); font-size: var(--text-sm); margin: 0;">' + data.descendantCount + ' 名后代将失去祖先关联</p>';
  }

  htmlStr += '<p style="font-weight: 600; margin: var(--space-sm) 0 var(--space-2xs);">孤儿记录</p>';
  if (data.orphanNames.length === 0) {
    htmlStr += '<p style="color: var(--text-muted); font-size: var(--text-sm); margin: 0;">不影响其他族人的关系连接</p>';
  } else {
    const shownOrphans = data.orphanNames.slice(0, 5);
    htmlStr += '<p style="font-size: var(--text-sm); margin: 0;">' + shownOrphans.map(esc).join('、') +
      (data.orphanNames.length > 5 ? ' 等 ' + data.orphanNames.length + ' 人' : '') +
      ' 将变成孤儿记录</p>';
  }

  htmlStr += '<p style="color: var(--error); font-size: var(--text-sm); margin: var(--space-sm) 0 0;">删除后重新添加将丢失生平、照片及全部关系记录</p>';

  const zeroRef = data.photos.filter(function(ph) { return ph.refCountAfterDelete <= 0; });
  if (zeroRef.length > 0) {
    deletePhotosToRemove = zeroRef.map(function(ph) { return ph.path; });
    htmlStr += '<p style="font-weight: 600; margin: var(--space-sm) 0 var(--space-2xs);">照片文件</p>';
    htmlStr += '<p style="font-size: var(--text-sm); margin: 0; word-break: break-all;">' +
      zeroRef.map(function(ph) { return esc(String(ph.path).replace(/^resources\//, '')); }).join('、') + '</p>';
    htmlStr += '<label style="display: flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); margin-top: var(--space-2xs); cursor: pointer;">' +
      '<input type="checkbox" id="delete-photos-cb" checked> 同时删除这些照片文件</label>';
  }

  htmlStr += '</div>';
  body.innerHTML = htmlStr;
  document.getElementById('delete-dialog-actions').style.display = 'flex';
}

async function executeDelete() {
  const btn = document.getElementById('delete-confirm-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 删除中…';
  try {
    const res = await fetch('/api/persons/' + encodeURIComponent(CURRENT_PERSON_ID), {
      method: 'DELETE',
      headers: { 'X-Confirm-Delete': 'true' },
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '删除失败');
    const cb = document.getElementById('delete-photos-cb');
    if (cb && cb.checked) {
      for (const path of deletePhotosToRemove) {
        const name = String(path).replace(/^resources\//, '');
        try {
          await fetch('/api/resources/' + encodeURIComponent(name), { method: 'DELETE' });
        } catch {}
      }
    }
    alert('已删除');
    window.location.href = '/persons';
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '确认删除';
    const body = document.getElementById('delete-dialog-body');
    const errEl = document.createElement('div');
    errEl.className = 'error-banner';
    errEl.style.marginTop = 'var(--space-sm)';
    errEl.innerHTML = '<i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message);
    body.appendChild(errEl);
  }
}

if (stateEl) {
  document.getElementById('add-rel-type').addEventListener('change', function() {
    document.getElementById('add-rel-direction-wrap').style.display = this.value === 'parent_child' ? 'block' : 'none';
  });
  document.getElementById('add-rel-counterpart').addEventListener('input', function() {
    updateAddRelCounterpartDisplay();
  });
  loadPersonsForDatalist();
  loadRelationManager();
}
