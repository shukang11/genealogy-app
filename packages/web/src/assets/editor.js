
let personMap = new Map();
let submitting = false;
let photos = [];          // current photo paths (uploaded + existing in edit mode)
let derivedGen = null;    // generation auto-derived from counterpart relation
let relationshipsCache = null;
let deletePhotosToRemove = [];

const stateEl = document.getElementById('editor-state');
const EDIT_ID = stateEl ? (stateEl.getAttribute('data-edit-id') || null) : null;
const CURRENT_PERSON_ID = EDIT_ID;

async function loadGenerationsForForm() {
  try {
    const res = await fetch('/api/generations');
    if (!res.ok) throw new Error('加载世代列表失败（HTTP ' + res.status + '）');
    const gens = await res.json();
    var htmlOpts = '<option value="">选择第几世</option>';
    gens.forEach(function(g) { htmlOpts += '<option value="' + g.number + '">第' + g.number + '世 · ' + esc(g.name) + '</option>'; });
    document.getElementById('add-gen').innerHTML = htmlOpts;
    if (gens.length === 0) {
      showError('当前项目没有世代数据，请先在"世代管理"页创建第 1 世');
    }
  } catch (err) {
    showError((err && err.message) || '加载世代列表失败，请确认项目已加载');
  }
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function loadPersonsForDatalist() {
  try {
    const res = await fetch('/api/persons');
    const persons = await res.json();
    let htmlOpts = '';
    persons.forEach(function(p) {
      const m = String(p.id || '').match(/^(?:gen|geneal_)(\d+)_/);
      const genNum = m ? parseInt(m[1], 10) : '??';
      const label = '第' + genNum + '世 · ' + p.name + ' (' + p.id + ')';
      personMap.set(label, p.id);
      htmlOpts += '<option value="' + esc(label) + '"></option>';
    });
    document.getElementById('persons-list').innerHTML = htmlOpts;
  } catch {}
}

function generateBirthOrderText(order, gender) {
  if (typeof order !== 'number' || isNaN(order) || order < 1) return '';
  const numerals = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  let prefix;
  if (order === 1) prefix = '长';
  else if (order === 2) prefix = '次';
  else if (order <= 10) prefix = numerals[order];
  else prefix = String(order);
  const isMale = gender === 'male' || gender === '男';
  const isFemale = gender === 'female' || gender === '女';
  return prefix + (isMale ? '子' : isFemale ? '女' : '');
}

function toInt(el) { return parseInt(el.value, 10) || undefined; }

function showError(msg) {
  const el = document.getElementById('form-error');
  el.textContent = msg;
  el.style.display = 'block';
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderPhoto(path) {
  const grid = document.getElementById('photo-preview');
  if (!grid) return;
  const displayPath = String(path).replace(/^resources\//, '');
  const item = document.createElement('div');
  item.className = 'photo-item';
  item.dataset.path = path;
  item.innerHTML = '<img src="/project-resources/' + encodeURIComponent(displayPath) + '" class="photo-thumb" alt="">' +
    '<button type="button" class="photo-remove" onclick="removePhoto(this)" aria-label="移除照片">×</button>';
  grid.appendChild(item);
}

function removePhoto(btn) {
  const item = btn.parentElement;
  const path = item.dataset.path;
  photos = photos.filter(function(p) { return p !== path; });
  item.remove();
}

async function uploadPhotos(files) {
  for (const file of files) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/resources', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '照片上传失败');
    photos.push(data.path);
    renderPhoto(data.path);
  }
}

async function getRelationships() {
  if (relationshipsCache === null) {
    const res = await fetch('/api/relationships');
    relationshipsCache = await res.json();
  }
  return relationshipsCache;
}

// R3: auto-derive the new person's generation from the counterpart relation.
function deriveGenerationFromCounterpart() {
  const input = document.getElementById('rel-counterpart');
  const genEl = document.getElementById('add-gen');
  const hint = document.getElementById('gen-hint');
  if (!input || !genEl || !hint) return;
  const text = input.value.trim();
  if (text === '') { hint.textContent = ''; return; }
  const id = personMap.get(text);
  const relType = document.getElementById('rel-type').value;
  if (!id || !relType) return;
  const m = String(id).match(/^(?:gen|geneal_)(\d+)_/);
  if (!m) return;
  const counterpartGen = parseInt(m[1], 10);
  let derived = counterpartGen;
  if (relType === 'parent_child') {
    const dirParent = document.querySelector('input[name="rel-direction"]:checked');
    if (dirParent && dirParent.value === 'parent') {
      derived = counterpartGen - 1; // new person is the parent
    } else {
      derived = counterpartGen + 1; // new person is the child
    }
  }
  if (derived < 1) {
    showError('无法登记关系：对方为第1世，新人是其父/母需要不存在的第0世');
    return;
  }
  derivedGen = String(derived);
  genEl.value = derivedGen; // only sticks when an option exists; R5 creates it on submit
  hint.textContent = '已根据关系自动选择第' + derived + '世';
}

// Show which person the counterpart input currently resolves to.
function updateCounterpartDisplay() {
  const input = document.getElementById('rel-counterpart');
  const display = document.getElementById('rel-counterpart-display');
  if (!input || !display) return;
  const text = input.value.trim();
  if (text === '') { display.textContent = ''; return; }
  const id = personMap.get(text);
  display.textContent = id ? '已选：' + text : '未匹配到有效族人，请从列表中选择';
}

// ── shared field listeners (both modes) ──
document.getElementById('add-birth-order').addEventListener('input', function() {
  const gender = document.getElementById('add-gender').value;
  document.getElementById('add-birth-order-text').value = generateBirthOrderText(toInt(this), gender);
});

document.getElementById('add-gender').addEventListener('change', function() {
  const orderEl = document.getElementById('add-birth-order');
  if (orderEl.value !== '') orderEl.dispatchEvent(new Event('input'));
  const wrap = document.getElementById('married-wrap');
  if (wrap) wrap.style.display = this.value === '女' ? 'block' : 'none';
});

document.getElementById('photo-input').addEventListener('change', async function() {
  const files = Array.from(this.files || []);
  this.value = '';
  if (files.length === 0) return;
  try {
    await uploadPhotos(files);
  } catch (err) {
    showError(err.message);
  }
});

// ── add-mode listeners ──
if (!EDIT_ID) {
  document.getElementById('rel-type').addEventListener('change', function() {
    document.getElementById('direction-wrap').style.display = this.value === 'parent_child' ? 'block' : 'none';
    deriveGenerationFromCounterpart();
  });

  document.querySelectorAll('input[name="rel-direction"]').forEach(function(r) {
    r.addEventListener('change', function() {
      deriveGenerationFromCounterpart();
    });
  });

  document.getElementById('rel-counterpart').addEventListener('input', function() {
    deriveGenerationFromCounterpart();
    updateCounterpartDisplay();
  });

  document.getElementById('add-gen').addEventListener('change', function() {
    // a manual selection overrides any auto-derived generation
    derivedGen = null;
    document.getElementById('gen-hint').textContent = '';
  });
}

async function submitForm() {
  if (submitting) return;
  const genEl = document.getElementById('add-gen');
  const nameEl = document.getElementById('add-name');
  const genderEl = document.getElementById('add-gender');
  const ziEl = document.getElementById('add-zi');
  const birthYearEl = document.getElementById('add-birth-year');
  const birthMonthEl = document.getElementById('add-birth-month');
  const birthDayEl = document.getElementById('add-birth-day');
  const deathYearEl = document.getElementById('add-death-year');
  const deathMonthEl = document.getElementById('add-death-month');
  const deathDayEl = document.getElementById('add-death-day');
  const orderEl = document.getElementById('add-birth-order');
  const orderTextEl = document.getElementById('add-birth-order-text');
  const storyEl = document.getElementById('add-story');
  const relTypeEl = document.getElementById('rel-type');
  const counterpartEl = document.getElementById('rel-counterpart');
  const notesEl = document.getElementById('rel-notes');

  const gen = genEl.value || derivedGen || '';
  const name = nameEl.value.trim();
  const gender = genderEl.value;
  if (!gen || !name || !gender) { showError('请选择世代、输入姓名并选择性别'); return; }
  const genNum = parseInt(gen, 10);

  const birthMonth = toInt(birthMonthEl);
  const birthDay = toInt(birthDayEl);
  const deathMonth = toInt(deathMonthEl);
  const deathDay = toInt(deathDayEl);
  const birthYear = toInt(birthYearEl);
  const deathYear = toInt(deathYearEl);
  if (birthDay !== undefined && birthMonth === undefined) { showError('出生日需要先填写出生月'); return; }
  if (deathDay !== undefined && deathMonth === undefined) { showError('逝世日需要先填写逝世月'); return; }
  if (birthYear !== undefined && deathYear !== undefined && deathYear < birthYear) { showError('逝世年份不能早于出生年份'); return; }

  const counterpartText = counterpartEl.value.trim();
  const counterpartId = counterpartText !== '' ? personMap.get(counterpartText) : undefined;
  if (counterpartText !== '') {
    if (!counterpartId) { showError('对方族人无效，请从列表中选择'); return; }
    if (!relTypeEl.value) { showError('请选择关系类型'); return; }
  }

  // R5: auto-create a missing generation
  const genExists = Array.from(genEl.options).some(function(o) { return o.value === String(genNum); });
  if (!genExists) {
    if (!confirm('第' + genNum + '世不存在，是否自动创建？')) return;
    try {
      const createRes = await fetch('/api/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: genNum }),
      });
      const createData = await createRes.json();
      if (!createRes.ok || createData.error) throw new Error(createData.error || '自动创建世代失败');
    } catch (err) { showError(err.message); return; }
    await loadGenerationsForForm();
    genEl.value = String(genNum);
  }

  // R10: orphan-record warning when no relation and not generation 1
  if (!counterpartId && genNum !== 1) {
    if (!confirm('未登记关系，将标记为孤儿记录，确认继续？')) return;
  }

  submitting = true;
  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 添加中…';

  try {
    const res = await fetch('/api/editor/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        generation: genNum,
        name: name,
        courtesy_name: ziEl.value.trim() || undefined,
        gender: gender,
        birth_year: toInt(birthYearEl),
        birth_month: birthMonth,
        birth_day: birthDay,
        death_year: toInt(deathYearEl),
        death_month: deathMonth,
        death_day: deathDay,
        birth_text: document.getElementById('add-birth-text').value.trim() || undefined,
        death_text: document.getElementById('add-death-text').value.trim() || undefined,
        birth_order: toInt(orderEl),
        birth_order_text: orderTextEl.value.trim() || undefined,
        story: storyEl.value.trim() || undefined,
        married_to: document.getElementById('add-married-to').value.trim() || undefined,
        photos: photos,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '添加失败');

    if (counterpartId) {
      let person1, person2;
      if (relTypeEl.value === 'parent_child') {
        const dirParent = document.querySelector('input[name="rel-direction"]:checked');
        if (dirParent && dirParent.value === 'parent') {
          person1 = data.id; person2 = counterpartId;
        } else {
          person1 = counterpartId; person2 = data.id;
        }
      } else {
        person1 = data.id; person2 = counterpartId;
      }

      // R9: client-side duplicate pre-flight (server 409 stays authoritative)
      let dupExists = false;
      try {
        const rels = await getRelationships();
        dupExists = rels.some(function(r) {
          if (r.type !== relTypeEl.value) return false;
          if (relTypeEl.value === 'parent_child') {
            return r.parent === person1 && r.child === person2;
          }
          return (r.person1 === person1 && r.person2 === person2)
              || (r.person1 === person2 && r.person2 === person1);
        });
      } catch {}
      if (dupExists) {
        alert('族人已新增（ID: ' + data.id + '），但该关系已存在，未重复登记');
        clearForm();
        return;
      }

      const relRes = await fetch('/api/editor/relation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: relTypeEl.value,
          person1: person1,
          person2: person2,
          notes: notesEl.value.trim() || undefined,
        }),
      });
      const relData = await relRes.json();
      if (!relRes.ok || relData.error) {
        alert('族人已新增（ID: ' + data.id + '），但关系登记失败: ' + (relData.error || '未知错误'));
        clearForm();
        return;
      }
    }

    alert('添加成功');
    clearForm();
  } catch (err) {
    showError(err.message);
  } finally {
    submitting = false;
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> 添加';
  }
}

async function initEditMode() {
  try {
    const res = await fetch('/api/persons/' + encodeURIComponent(EDIT_ID));
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '加载失败');
    const person = data.person;
    document.getElementById('edit-person-name').textContent = person.name;
    document.getElementById('edit-person-id-static').textContent = person.id;
    const m = String(person.id || '').match(/^(?:gen|geneal_)(\d+)_/);
    const genNum = m ? parseInt(m[1], 10) : null;
    let genLabel = genNum ? '第' + genNum + '世' : '未知世代';
    try {
      const gensRes = await fetch('/api/generations');
      const gens = await gensRes.json();
      const g = gens.find(function(g2) { return g2.number === genNum; });
      if (g) genLabel = '第' + g.number + '世 · ' + g.name;
    } catch {}
    document.getElementById('edit-person-gen').textContent = genLabel;

    document.getElementById('add-zi').value = person.courtesy_name || '';
    document.getElementById('add-gender').value = person.gender === 'male' ? '男' : person.gender === 'female' ? '女' : '';
    document.getElementById('add-birth-year').value = person.birth_year || '';
    document.getElementById('add-birth-month').value = person.birth_month || '';
    document.getElementById('add-birth-day').value = person.birth_day || '';
    document.getElementById('add-death-year').value = person.death_year || '';
    document.getElementById('add-death-month').value = person.death_month || '';
    document.getElementById('add-death-day').value = person.death_day || '';
    document.getElementById('add-birth-text').value = person.birth_text || '';
    document.getElementById('add-death-text').value = person.death_text || '';
    document.getElementById('add-birth-order').value = person.birth_order || '';
    document.getElementById('add-birth-order-text').value = person.birth_order_text || '';
    document.getElementById('add-story').value = person.story || '';
    document.getElementById('add-married-to').value = person.married_to || '';
    const marriedWrap = document.getElementById('married-wrap');
    if (marriedWrap) marriedWrap.style.display = person.gender === 'female' ? 'block' : 'none';
    photos = Array.isArray(person.photos) ? person.photos.slice() : [];
    photos.forEach(function(path) { renderPhoto(path); });
  } catch (err) {
    showError(err.message);
  }
}

async function submitEdit() {
  if (submitting) return;
  const genderEl = document.getElementById('add-gender');
  const gender = genderEl.value;
  if (!gender) { showError('请选择性别'); return; }

  const birthYear = toInt(document.getElementById('add-birth-year'));
  const birthMonth = toInt(document.getElementById('add-birth-month'));
  const birthDay = toInt(document.getElementById('add-birth-day'));
  const deathYear = toInt(document.getElementById('add-death-year'));
  const deathMonth = toInt(document.getElementById('add-death-month'));
  const deathDay = toInt(document.getElementById('add-death-day'));
  if (birthDay !== undefined && birthMonth === undefined) { showError('出生日需要先填写出生月'); return; }
  if (deathDay !== undefined && deathMonth === undefined) { showError('逝世日需要先填写逝世月'); return; }
  if (birthYear !== undefined && deathYear !== undefined && deathYear < birthYear) { showError('逝世年份不能早于出生年份'); return; }

  submitting = true;
  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 保存中…';

  try {
    const res = await fetch('/api/persons/' + encodeURIComponent(EDIT_ID), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courtesy_name: document.getElementById('add-zi').value.trim() || undefined,
        gender: gender,
        birth_year: birthYear,
        birth_month: birthMonth,
        birth_day: birthDay,
        death_year: deathYear,
        death_month: deathMonth,
        death_day: deathDay,
        birth_text: document.getElementById('add-birth-text').value.trim() || undefined,
        death_text: document.getElementById('add-death-text').value.trim() || undefined,
        birth_order: toInt(document.getElementById('add-birth-order')),
        birth_order_text: document.getElementById('add-birth-order-text').value.trim() || undefined,
        story: document.getElementById('add-story').value.trim() || undefined,
        married_to: document.getElementById('add-married-to').value.trim() || undefined,
        photos: photos,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || '保存失败');
    window.location.href = '/person/' + encodeURIComponent(EDIT_ID);
  } catch (err) {
    showError(err.message);
  } finally {
    submitting = false;
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> 保存修改';
  }
}

function resetForm() {
  // 新增模式：清空整张表单（含关系与照片），回到初始状态
  clearForm();
  const nameEl = document.getElementById('add-name');
  if (nameEl) nameEl.value = '';
  document.getElementById('form-error').style.display = 'none';
  // 重置世代下拉到占位项
  const genEl = document.getElementById('add-gen');
  if (genEl) genEl.value = '';
}

// 编辑模式取消：返回该族人详情页
function cancelEdit() {
  if (EDIT_ID) {
    window.location.href = '/person/' + encodeURIComponent(EDIT_ID);
  } else {
    window.location.href = '/persons';
  }
}

function clearForm() {
  document.getElementById('add-name').value = '';
  document.getElementById('add-zi').value = '';
  document.getElementById('add-gender').value = '';
  document.getElementById('add-birth-year').value = '';
  document.getElementById('add-birth-month').value = '';
  document.getElementById('add-birth-day').value = '';
  document.getElementById('add-death-year').value = '';
  document.getElementById('add-death-month').value = '';
  document.getElementById('add-death-day').value = '';
  document.getElementById('add-birth-text').value = '';
  document.getElementById('add-death-text').value = '';
  document.getElementById('add-birth-order').value = '';
  document.getElementById('add-birth-order-text').value = '';
  document.getElementById('add-story').value = '';
  document.getElementById('add-married-to').value = '';
  document.getElementById('married-wrap').style.display = 'none';
  document.getElementById('rel-type').value = '';
  document.getElementById('direction-wrap').style.display = 'none';
  document.getElementById('rel-direction-child').checked = true;
  document.getElementById('rel-counterpart').value = '';
  document.getElementById('rel-counterpart-display').textContent = '';
  document.getElementById('rel-notes').value = '';
  document.getElementById('form-error').style.display = 'none';
  photos = [];
  derivedGen = null;
  document.getElementById('gen-hint').textContent = '';
  document.getElementById('photo-preview').innerHTML = '';
  document.getElementById('add-name').focus();
}

// ── delete dialog (shared by editor + person detail) ──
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

if (EDIT_ID) {
  initEditMode();
} else {
  loadGenerationsForForm();
  loadPersonsForDatalist();
}
