/** @jsxImportSource hono/jsx */
/**
 * Generation Manager Page — manage TOML generations (add/view/delete).
 *
 * Aligned with prototypes/generation-mgr.html:
 * - row cards with ordinal badge, character chip, person/relation counts, edit link
 * - add / delete confirm modals (delete keeps the "non-empty undeletable" guard)
 * - loading (skeleton) / empty / error states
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
      <style>{`
.gen-list { display: flex; flex-direction: column; gap: var(--sa-space-sm); }
.gen-card {
  display: flex; align-items: center; gap: var(--sa-space-md);
  padding: var(--sa-space-md) var(--sa-space-lg);
  background: var(--sa-surface); border: 1px solid var(--sa-border);
  border-radius: var(--sa-radius);
}
.gen-card:hover { border-color: var(--sa-border-dark); }
.gen-num {
  width: 2.5rem; height: 2.5rem; border-radius: 50%;
  background: var(--sa-border-light); color: var(--sa-primary);
  display: flex; align-items: center; justify-content: center;
  font-size: var(--sa-text-base); font-weight: 700; flex-shrink: 0;
  font-feature-settings: "tnum";
}
.gen-info { flex: 1; min-width: 0; }
.gen-name { font-size: var(--sa-text-base); font-weight: 600; color: var(--sa-text); }
.gen-meta { font-size: var(--sa-text-sm); color: var(--sa-text-muted); margin-top: 2px; }
.gen-meta span { margin-right: var(--sa-space-sm); }
.gen-character {
  display: inline-block; padding: 0.1rem 0.5rem; background: var(--sa-border-light);
  border-radius: 3px; font-size: var(--sa-text-xs); color: var(--sa-text-secondary);
  margin-right: var(--sa-space-sm);
}
.gen-actions { display: flex; gap: var(--sa-space-2xs); flex-shrink: 0; }
`}</style>

      <div id="gen-mgr-root">
        <div id="gen-loading">
          <div class="page-header">
            <div>
              <h1>世代管理</h1>
              <div class="meta">正在加载…</div>
            </div>
          </div>
          <div class="skeleton" style="height: 4rem; margin-bottom: var(--sa-space-sm);"></div>
          <div class="skeleton" style="height: 4rem; margin-bottom: var(--sa-space-sm);"></div>
          <div class="skeleton" style="height: 4rem; margin-bottom: var(--sa-space-sm);"></div>
          <div class="skeleton" style="height: 4rem; margin-bottom: var(--sa-space-sm);"></div>
        </div>

        <div id="gen-error" style="display: none;">
          <div class="page-header">
            <div>
              <h1>世代管理</h1>
              <div class="meta">加载失败</div>
            </div>
          </div>
          <div class="error-banner">
            <i class="fa-solid fa-circle-exclamation"></i>
            <div>
              <h4>无法读取项目目录</h4>
              <p><code>genNN_*</code> 目录结构损坏或缺少 genealogy.yaml 配置文件。</p>
            </div>
          </div>
          <a href="/validation" class="btn"><i class="fa-solid fa-circle-check"></i> 运行诊断</a>
        </div>

        <div id="gen-content" style="display: none;">
          <div class="page-header">
            <div>
              <h1>世代管理</h1>
              <div class="meta" id="gen-summary"></div>
            </div>
            <div class="page-header-actions">
              <button class="btn btn-primary" onclick="openAddModal()"><i class="fa-solid fa-plus"></i> 添加世代</button>
            </div>
          </div>
          <div id="gen-list"></div>
        </div>
      </div>

      {html`
<script>
var gens = [];
var deleteTarget = null;
var CN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四", "十五"];

function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function showModal(id) { document.getElementById(id).classList.add("show"); }
function hideModal(id) { document.getElementById(id).classList.remove("show"); }

async function loadGenerations() {
  document.getElementById("gen-loading").style.display = "";
  document.getElementById("gen-error").style.display = "none";
  document.getElementById("gen-content").style.display = "none";
  try {
    const res = await fetch("/api/generations/detail");
    if (!res.ok) throw new Error("HTTP " + res.status);
    gens = await res.json();
    gens.sort(function (a, b) { return a.number - b.number; });
    document.getElementById("gen-loading").style.display = "none";
    document.getElementById("gen-content").style.display = "";
    if (gens.length === 0) {
      document.getElementById("gen-list").innerHTML =
        '<div class="empty-state"><i class="fa-solid fa-layer-group"></i>' +
        '<h3 style="font-size: var(--sa-text-lg); font-weight: 600; color: var(--sa-text-secondary); margin: 0 0 var(--sa-space-2xs);">还没有世代</h3>' +
        '<p>添加第一个世代开始编纂族谱。</p>' +
        '<button class="btn btn-primary" onclick="openAddModal()"><i class="fa-solid fa-plus"></i> 添加第一世</button></div>';
      updateSummary();
      return;
    }
    updateSummary();
    renderGenList();
  } catch (err) {
    document.getElementById("gen-loading").style.display = "none";
    document.getElementById("gen-error").style.display = "";
  }
}

function updateSummary() {
  const el = document.getElementById("gen-summary");
  if (gens.length === 0) {
    el.innerHTML = "尚未添加任何世代";
    return;
  }
  const first = gens[0].label || gens[0].generationName || ("第" + gens[0].number + "世");
  const last = gens[gens.length - 1].label || gens[gens.length - 1].generationName || ("第" + gens[gens.length - 1].number + "世");
  el.innerHTML =
    '<span>共 <span class="num-em">' + gens.length + '</span> 代</span>' +
    '<span>从' + esc(first) + ' 到 ' + esc(last) + '</span>';
}

function renderGenList() {
  const items = gens.map(function (g) {
    const name = g.label || g.generationName || ("第" + g.number + "世");
    const canDelete = g.personCount === 0 && g.number !== 1;
    return '<div class="gen-card">' +
      '<div class="gen-num">' + String(g.number).padStart(2, "0") + "</div>" +
      '<div class="gen-info">' +
        '<div class="gen-name">' + esc(name) + "</div>" +
        '<div class="gen-meta">' +
          (g.character ? '<span class="gen-character">' + esc(g.character) + "</span>" : "") +
          "<span>" + g.personCount + " 人</span>" +
          "<span>" + g.relationshipCount + " 组关系</span>" +
        "</div>" +
      "</div>" +
      '<div class="gen-actions">' +
        '<a href="/persons?gen=' + g.number + '" class="btn btn-sm"><i class="fa-solid fa-pen-to-square"></i> 编辑</a>' +
        (canDelete ? '<button class="btn btn-sm btn-danger" onclick="openDeleteModal(' + g.number + ')"><i class="fa-solid fa-trash-can"></i></button>' : "") +
      "</div>" +
      "</div>";
  }).join("");
  document.getElementById("gen-list").innerHTML = items;
}

// ── 添加世代 ──
function openAddModal() {
  // 世代编号必须连续：只能追加当前最大序号 + 1
  var next = gens.length ? gens[gens.length - 1].number + 1 : 1;
  document.getElementById("add-gen-num").value = next;
  document.getElementById("add-gen-name").value = "第" + (CN[next] || next) + "世";
  document.getElementById("add-gen-char").value = "";
  document.getElementById("add-gen-msg").textContent = "";
  showModal("add-modal");
}

function closeAddModal() { hideModal("add-modal"); }

async function confirmAdd() {
  const num = parseInt(document.getElementById("add-gen-num").value, 10);
  const name = document.getElementById("add-gen-name").value.trim();
  const character = document.getElementById("add-gen-char").value.trim();
  const msg = document.getElementById("add-gen-msg");
  if (!num || num < 1 || !name) { msg.textContent = "请填写世代序号与名称"; return; }
  if (gens.some(function (g) { return g.number === num; })) { msg.textContent = "该世代序号已存在"; return; }
  try {
    const res = await fetch("/api/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: num, name: name, character: character || undefined }),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || "HTTP " + res.status);
    hideModal("add-modal");
    loadGenerations();
  } catch (err) {
    msg.textContent = "添加失败: " + err.message;
  }
}

// ── 删除世代 ──
function openDeleteModal(num) {
  const gen = gens.find(function (g) { return g.number === num; });
  if (!gen) return;
  deleteTarget = gen;
  const name = gen.label || gen.generationName || ("第" + gen.number + "世");
  document.getElementById("del-gen-name").textContent = name;
  document.getElementById("del-gen-summary").textContent =
    (gen.character ? ("字辈「" + gen.character + "」 · ") : "") + gen.personCount + " 人 · " + gen.relationshipCount + " 组关系";
  const warn = document.getElementById("del-gen-warn");
  if (gen.personCount > 0) {
    warn.textContent = "删除后，该世代的族人与关系数据将一并移除，无法恢复。";
    warn.className = "modal-desc warn";
  } else {
    warn.textContent = "该世代暂无族人数据，删除后目录将被移除。";
    warn.className = "modal-desc";
  }
  showModal("delete-modal");
}

function closeDeleteModal() { hideModal("delete-modal"); deleteTarget = null; }

async function confirmDelete() {
  if (!deleteTarget) return;
  const num = deleteTarget.number;
  try {
    const res = await fetch("/api/generations/" + num, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || "HTTP " + res.status);
    hideModal("delete-modal");
    deleteTarget = null;
    loadGenerations();
  } catch (err) {
    alert("删除失败: " + err.message);
  }
}

document.querySelectorAll(".modal-overlay").forEach(function (ov) {
  ov.addEventListener("click", function (e) { if (e.target === ov) ov.classList.remove("show"); });
});

loadGenerations();
</script>

<div class="modal-overlay" id="add-modal">
  <div class="modal-box">
    <h3>添加世代</h3>
    <p class="modal-desc">新增一个世代目录（genNN_名称）。世代序号必须连续，系统自动追加为下一世。</p>
    <div class="form-group">
      <div class="field">
        <label for="add-gen-num">世代序号</label>
        <input type="number" id="add-gen-num" min="1" readonly style="width: 120px; background: var(--sa-border-light);">
      </div>
    </div>
    <div class="form-group">
      <div class="field">
        <label for="add-gen-name">世代名称</label>
        <input type="text" id="add-gen-name" placeholder="如 第六世">
      </div>
    </div>
    <div class="form-group">
      <div class="field">
        <label for="add-gen-char">辈分用字（可选）</label>
        <input type="text" id="add-gen-char" maxlength="1" placeholder="如 光" style="width: 120px;">
      </div>
    </div>
    <p id="add-gen-msg" class="modal-error"></p>
    <div class="modal-actions">
      <button class="btn" onclick="closeAddModal()">取消</button>
      <button class="btn btn-primary" onclick="confirmAdd()"><i class="fa-solid fa-plus"></i> 添加</button>
    </div>
  </div>
</div>

<div class="modal-overlay" id="delete-modal">
  <div class="modal-box">
    <h3>删除世代</h3>
    <p class="modal-desc">即将删除 <strong id="del-gen-name"></strong>（<span id="del-gen-summary"></span>）</p>
    <p class="modal-desc" id="del-gen-warn"></p>
    <div class="modal-actions">
      <button class="btn" onclick="closeDeleteModal()">取消</button>
      <button class="btn btn-danger" onclick="confirmDelete()"><i class="fa-solid fa-trash-can"></i> 确认删除</button>
    </div>
  </div>
</div>
      `}
    </Layout>
  );
}
