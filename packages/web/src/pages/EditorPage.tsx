/** @jsxImportSource hono/jsx */
/**
 * Editor Page — single form: add a person, optionally register a relation.
 *
 * One card for person fields, one optional relation card (skip by leaving the
 * counterpart empty). All writes go through core-backed endpoints (/api/editor/*).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";

export default function EditorPage() {
  return (
    <Layout title="编辑" currentPage="editor" extraHead={`
<style>
  #editor-app { display: flex; flex-direction: column; height: 100%; max-width: 640px; margin: 0 auto; }
  .editor-pane { display: none; }
  .editor-pane.active { display: block; }
  .form-section { margin-bottom: var(--space-md); }
  .form-row { display: flex; gap: var(--space-sm); flex-wrap: wrap; }
  .form-row .field { flex: 1; min-width: 80px; }
  .direction-row { display: flex; gap: var(--space-md); align-items: center; margin-bottom: var(--space-sm); }
  .direction-row label { display: flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); cursor: pointer; }
</style>
    `}>
      <div class="page-header">
        <h1>编辑</h1>
      </div>
      <div id="editor-app">
        <div class="card">
          <h3>新增族人</h3>
          <div class="form-section">
            <div class="field">
              <label>世代 <span style="color: var(--error);">*</span></label>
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
              <label>性别 <span style="color: var(--error);">*</span></label>
              <select id="add-gender" class="field" style="margin-bottom: var(--space-sm);">
                <option value="">—</option>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </div>
            <div class="form-row">
              <div class="field">
                <label>出生年</label>
                <input type="number" id="add-birth-year" class="field" />
              </div>
              <div class="field">
                <label>出生月</label>
                <input type="number" id="add-birth-month" class="field" min="1" max="12" />
              </div>
              <div class="field">
                <label>出生日</label>
                <input type="number" id="add-birth-day" class="field" min="1" max="31" />
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label>逝世年</label>
                <input type="number" id="add-death-year" class="field" />
              </div>
              <div class="field">
                <label>逝世月</label>
                <input type="number" id="add-death-month" class="field" min="1" max="12" />
              </div>
              <div class="field">
                <label>逝世日</label>
                <input type="number" id="add-death-day" class="field" min="1" max="31" />
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label>排行</label>
                <input type="number" id="add-birth-order" class="field" min="1" />
              </div>
              <div class="field">
                <label>排行文字</label>
                <input type="text" id="add-birth-order-text" class="field" />
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top: var(--space-md);">
          <h3>登记关系</h3>
          <p style="color: var(--text-muted); font-size: var(--text-sm); margin-bottom: var(--space-md);">可选：同时将此人与已有族人关联</p>
          <div class="form-section">
            <div class="field">
              <label>关系类型</label>
              <select id="rel-type" class="field" style="margin-bottom: var(--space-sm);">
                <option value="">—</option>
                <option value="parent_child">父母</option>
                <option value="sibling">兄弟</option>
                <option value="spouse">夫妻</option>
              </select>
            </div>
            <div id="direction-wrap" style="display: none;">
              <div class="direction-row">
                <label><input type="radio" name="rel-direction" value="parent" /> 新人是父/母</label>
                <label><input type="radio" name="rel-direction" value="child" id="rel-direction-child" checked /> 新人是子/女</label>
              </div>
            </div>
            <div class="field">
              <label>对方</label>
              <input type="text" id="rel-counterpart" class="field" list="persons-list" style="margin-bottom: var(--space-sm);" />
              <datalist id="persons-list"></datalist>
            </div>
            <div class="field">
              <label>备注</label>
              <input type="text" id="rel-notes" class="field" placeholder="如：继子、养女、入赘…" />
            </div>
          </div>
        </div>

        <div id="form-error" class="error-banner" style="display: none; margin-top: var(--space-sm);"></div>
        <button id="submit-btn" class="btn btn-primary" onclick="submitForm()" style="margin-top: var(--space-sm);">
          <i class="fa-solid fa-user-plus"></i> 添加
        </button>
      </div>

      {html`
<script>
let personMap = new Map();
let submitting = false;

async function loadGenerationsForForm() {
  try {
    const res = await fetch('/api/generations');
    const gens = await res.json();
    var htmlOpts = '<option value="">选择第几世</option>';
    gens.forEach(function(g) { htmlOpts += '<option value="' + g.number + '">' + g.name + '</option>'; });
    document.getElementById('add-gen').innerHTML = htmlOpts;
  } catch {}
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
      const m = String(p.id || '').match(/^gen(\d{2})_/);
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

document.getElementById('add-birth-order').addEventListener('input', function() {
  const gender = document.getElementById('add-gender').value;
  document.getElementById('add-birth-order-text').value = generateBirthOrderText(toInt(this), gender);
});

document.getElementById('add-gender').addEventListener('change', function() {
  const orderEl = document.getElementById('add-birth-order');
  if (orderEl.value !== '') orderEl.dispatchEvent(new Event('input'));
});

document.getElementById('rel-type').addEventListener('change', function() {
  document.getElementById('direction-wrap').style.display = this.value === 'parent_child' ? 'block' : 'none';
});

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
  const relTypeEl = document.getElementById('rel-type');
  const counterpartEl = document.getElementById('rel-counterpart');
  const notesEl = document.getElementById('rel-notes');

  const gen = genEl.value;
  const name = nameEl.value.trim();
  const gender = genderEl.value;
  if (!gen || !name || !gender) { showError('请选择世代、输入姓名并选择性别'); return; }

  const birthMonth = toInt(birthMonthEl);
  const birthDay = toInt(birthDayEl);
  const deathMonth = toInt(deathMonthEl);
  const deathDay = toInt(deathDayEl);
  if (birthDay !== undefined && birthMonth === undefined) { showError('出生日需要先填写出生月'); return; }
  if (deathDay !== undefined && deathMonth === undefined) { showError('逝世日需要先填写逝世月'); return; }

  const counterpartText = counterpartEl.value.trim();
  const counterpartId = counterpartText !== '' ? personMap.get(counterpartText) : undefined;
  if (counterpartText !== '') {
    if (!counterpartId) { showError('对方族人无效，请从列表中选择'); return; }
    if (!relTypeEl.value) { showError('请选择关系类型'); return; }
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
        generation: parseInt(gen, 10),
        name: name,
        courtesy_name: ziEl.value.trim() || undefined,
        gender: gender,
        birth_year: toInt(birthYearEl),
        birth_month: birthMonth,
        birth_day: birthDay,
        death_year: toInt(deathYearEl),
        death_month: deathMonth,
        death_day: deathDay,
        birth_order: toInt(orderEl),
        birth_order_text: orderTextEl.value.trim() || undefined,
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
  document.getElementById('add-birth-order').value = '';
  document.getElementById('add-birth-order-text').value = '';
  document.getElementById('rel-type').value = '';
  document.getElementById('direction-wrap').style.display = 'none';
  document.getElementById('rel-direction-child').checked = true;
  document.getElementById('rel-counterpart').value = '';
  document.getElementById('rel-notes').value = '';
  document.getElementById('form-error').style.display = 'none';
  document.getElementById('add-name').focus();
}

loadGenerationsForForm();
loadPersonsForDatalist();
</script>
      `}
    </Layout>
  );
}
