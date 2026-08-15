/** @jsxImportSource hono/jsx */
/**
 * Person Detail Page — individual person profile with info grid, relatives,
 * photos, edit/delete actions, and inline relation management.
 *
 * Data is rendered server-side from project state. Expects an `id` prop.
 * Relation add/delete + the delete-consequence dialog run client-side.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import type { Person, Relationship } from "@genealogy/core";
import { escapeHtml, genderIcon, lifeSpan } from "../lib/util";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";

export interface PersonDetailData {
  person: Person;
  parents: Array<{ person: Person; relation: Relationship }>;
  spouses: Array<{ person: Person; relation: Relationship }>;
  children: Array<{ person: Person; relation: Relationship }>;
  siblings: Array<{ person: Person; relation: Relationship }>;
}

interface RelativeItem {
  person: Person;
  relation: Relationship;
}

/** 世代号从 ID 前缀推导（gen01_… / geneal_01_…）。 */
function genOf(id: string): number {
  const m = id.match(/^(?:gen|geneal_)(\d{2})_/);
  return m ? Number.parseInt(m[1], 10) : NaN;
}

/** 关系在相对当前人下的显示 tag（父/母/夫/妻/子/女/养…）。 */
function relTag(item: RelativeItem): string {
  const g = item.person.gender;
  const rel = item.relation;
  switch (rel.type) {
    case "parent_child":
    case "adoption":
      return g === "male" ? "父" : "母";
    case "adoption_out":
      // 当前人是出嗣子；对方可能是生父/生母或养父/养母，简化显示为父/母
      return g === "male" ? "父" : "母";
    case "spouse":
      return g === "male" ? "夫" : "妻";
    case "sibling":
      return g === "male" ? "兄弟" : "姐妹";
    default:
      return "";
  }
}

/** 关系 meta：世代 + 生卒（若对方有记录）。 */
function relMeta(item: RelativeItem): string {
  const p = item.person;
  const genNum = genOf(p.id);
  const gen = Number.isNaN(genNum) ? "" : `第${genNum}世`;
  const life = lifeSpan(p);
  return [gen, life].filter(Boolean).join(" · ");
}

export default function PersonDetailPage({ id }: { id: string }) {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="empty-state"><i class="fa-solid fa-user-slash"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  const { project, error } = loadProject();
  if (!project) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="error-banner" style="margin: var(--space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目数据校验失败，无法加载族人详情。
          {error ? <div style="font-size: var(--text-sm); margin-top: var(--space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }
  const allPersons = project.getAllPersons();

  const person = allPersons.find((p: Person) => p.id === id);

  if (!person) {
    return (
      <Layout title="未找到族人" currentPage="person-detail" activePage="persons">
        <div class="empty-state">
          <i class="fa-solid fa-user-slash"></i>
          <p>未找到该族人 · ID {escapeHtml(id)} 不存在</p>
          <a href="/persons" class="back-link" style="justify-content:center;margin-top:var(--space-md);"><i class="fa-solid fa-arrow-left"></i> 返回族人列表</a>
        </div>
      </Layout>
    );
  }

  // Resolve relationships
  const allRelationships = project.getAllRelationships();
  const personMap = new Map(allPersons.map((p: Person) => [p.id, p]));
  const parents: RelativeItem[] = [];
  const spouses: RelativeItem[] = [];
  const children: RelativeItem[] = [];
  const siblings: RelativeItem[] = [];

  for (const rel of allRelationships) {
    if (rel.type === "parent_child") {
      if (rel.child === id) {
        const p = personMap.get(rel.parent);
        if (p) parents.push({ person: p, relation: rel });
      }
      if (rel.parent === id) {
        const c = personMap.get(rel.child ?? "");
        if (c) children.push({ person: c, relation: rel });
      }
    } else if (rel.type === "spouse") {
      const otherId = rel.person1 === id ? rel.person2 : rel.person1;
      const sp = personMap.get(otherId);
      if (sp) spouses.push({ person: sp, relation: rel });
    } else if (rel.type === "sibling") {
      const otherId = rel.person1 === id ? rel.person2 : rel.person1;
      const sb = personMap.get(otherId);
      if (sb) siblings.push({ person: sb, relation: rel });
    } else if (rel.type === "adoption") {
      if (rel.child === id) {
        const p = personMap.get(rel.parent);
        if (p) parents.push({ person: p, relation: rel });
      }
      if (rel.parent === id && rel.child) {
        const c = personMap.get(rel.child);
        if (c) children.push({ person: c, relation: rel });
      }
    } else if (rel.type === "adoption_out") {
      if (rel.adoptive_child === id) {
        const bio = personMap.get(rel.biological_parent);
        if (bio) parents.push({ person: bio, relation: rel });
        const adoptive = personMap.get(rel.adoptive_parent);
        if (adoptive) parents.push({ person: adoptive, relation: rel });
      }
    }
  }

  const eraText = [person.birth_text, person.death_text].filter(Boolean).join(" — ");

  const relativeCard = (title: string, icon: string, items: RelativeItem[]): JSX.Element | null => {
    if (items.length === 0) return null;
    return (
      <div class="card" style="margin-bottom: var(--space-sm);">
        <div class="relation-section">
          <div class="relation-label"><i class={icon}></i> {title}</div>
          {items.map((item) => (
            <div class="relation-item" style="display: flex; align-items: center; gap: var(--space-sm); padding: var(--space-xs) 0; border-bottom: 1px solid var(--border-light);">
              <span class="rel-name"><a href={`/person/${escapeHtml(item.person.id)}`}>{genderIcon(item.person.gender)}{escapeHtml(item.person.name)}</a></span>
              <span class="rel-tag">{relTag(item)}</span>
              <span class="rel-meta">{relMeta(item)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Layout title="族人详情" currentPage="person-detail" activePage="persons">
      <div class="page-header">
        <a href="/persons" class="back-link"><i class="fa-solid fa-arrow-left"></i> 返回</a>
      </div>

      <div style="display: flex; gap: var(--space-sm); margin-bottom: var(--space-md);">
        <a href={`/editor?id=${encodeURIComponent(id)}`} class="btn btn-primary">
          <i class="fa-solid fa-pen-to-square"></i> 编辑资料
        </a>
        <button class="btn btn-ghost" style="color: var(--error);" id="delete-person-btn" onclick="confirmDeletePerson()">
          <i class="fa-solid fa-trash-can"></i> 删除…
        </button>
      </div>

      <div class="person-detail">
        <div class="card" style="margin-bottom: var(--space-md);">
          <div class="person-header">
            <div class="person-avatar" id="person-avatar">
              <span class="avatar-fallback">{escapeHtml((person.name || "?").charAt(0))}</span>
              {Array.isArray(person.photos) && person.photos.length > 0 && (
                <img class="avatar-img" src={`/project-resources/${encodeURIComponent(String(person.photos[0]).replace(/^resources\//, ""))}`} alt="" />
              )}
            </div>
            <div class="person-title">
              <div class="name">
                {genderIcon(person.gender)}{escapeHtml(person.name)}
                {person.courtesy_name && <span class="zi">{escapeHtml(person.courtesy_name)}</span>}
              </div>
              <div class="life">{lifeSpan(person) || "生卒不详"}{eraText ? `（${eraText}）` : ""}</div>
              <div>
                <span class="id-tag">{escapeHtml(person.id)}</span>
              </div>
            </div>
          </div>

          <div class="info-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-sm);">
            <div class="info-item">
              <span class="info-label">世代</span>
              <span class="info-value">{Number.isNaN(genOf(person.id)) ? "—" : `${genOf(person.id)} 世`}</span>
            </div>
            <div class="info-item">
              <span class="info-label">字</span>
              <span class="info-value">{escapeHtml(person.courtesy_name ?? "—")}</span>
            </div>
            <div class="info-item">
              <span class="info-label">性别</span>
              <span class="info-value">{person.gender === "male" ? "男" : person.gender === "female" ? "女" : "—"}</span>
            </div>
            <div class="info-item">
              <span class="info-label">排行</span>
              <span class="info-value">{escapeHtml(person.birth_order_text ?? (person.birth_order != null ? `${person.birth_order}` : "—"))}</span>
            </div>
            <div class="info-item">
              <span class="info-label">生卒</span>
              <span class="info-value">{lifeSpan(person) || "—"}</span>
            </div>
            {person.married_to && (
              <div class="info-item">
                <span class="info-label">出嫁</span>
                <span class="info-value">{escapeHtml(person.married_to)}</span>
              </div>
            )}
            {person.story && (
              <div class="info-item" style="grid-column: 1 / -1;">
                <span class="info-label">生平</span>
                <span class="info-value">{escapeHtml(person.story)}</span>
              </div>
            )}
          </div>

          {Array.isArray(person.photos) && person.photos.length > 0 && (
            <div style="margin-top: var(--space-md);">
              <h3 style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: var(--space-sm);">
                <i class="fa-solid fa-images"></i> 照片
              </h3>
              <div class="photo-grid">
                {person.photos.map((p: string) => {
                  const displayPath = p.replace(/^resources\//, "");
                  return (
                    <a href="javascript:void(0)" class="photo-item" data-photo={`/project-resources/${encodeURIComponent(displayPath)}`} onclick="openPhotoLightbox(this)">
                      <img src={`/project-resources/${encodeURIComponent(displayPath)}`} class="photo-thumb" loading="lazy" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {relativeCard("父母", "fa-solid fa-people-arrows", parents)}
        {relativeCard("配偶", "fa-solid fa-ring", spouses)}
        {relativeCard("子女", "fa-solid fa-child", children)}
        {relativeCard("兄弟姐妹", "fa-solid fa-people-group", siblings)}

        <div class="card" style="margin-top: var(--space-md);" id="relation-manager">
          <h3>关系管理</h3>
          <div id="relation-list" style="margin-bottom: var(--space-sm);"></div>
          <details>
            <summary style="cursor: pointer; font-size: var(--text-sm); color: var(--text-muted);">添加关系</summary>
            <div style="margin-top: var(--space-sm);" class="form-section">
              <div class="field">
                <label>关系类型</label>
                <p class="field-hint">父母（需指定方向）/ 配偶 / 兄弟</p>
                <select id="add-rel-type">
                  <option value="parent_child">父母</option>
                  <option value="spouse">配偶</option>
                  <option value="sibling">兄弟</option>
                </select>
              </div>
              <div id="add-rel-direction-wrap" style="display: none;">
                <div class="direction-row" style="display: flex; gap: var(--space-md); align-items: center; margin-bottom: var(--space-sm);">
                  <label style="display: flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); cursor: pointer;">
                    <input type="radio" name="add-rel-direction" value="parent" /> 当前人是父/母
                  </label>
                  <label style="display: flex; align-items: center; gap: var(--space-2xs); font-size: var(--text-sm); cursor: pointer;">
                    <input type="radio" name="add-rel-direction" value="child" checked /> 当前人是子/女
                  </label>
                </div>
                <p class="field-hint" style="margin-bottom: var(--space-sm);">"当前人是父/母" = 当前人是对方的长辈</p>
              </div>
              <div class="field">
                <label>对方</label>
                <p class="field-hint">从列表中选择（可输入筛选），选项格式：第N世 · 姓名 (ID)</p>
                <input type="text" id="add-rel-counterpart" list="add-rel-persons-list" />
                <p id="add-rel-counterpart-display" class="field-hint" style="color: var(--accent);"></p>
                <datalist id="add-rel-persons-list"></datalist>
              </div>
              <div class="field">
                <label>备注</label>
                <input type="text" id="add-rel-notes" placeholder="如：继子、养女、入赘…" />
              </div>
              <div id="add-rel-error" class="error-banner" style="display: none; margin-bottom: var(--space-sm);"></div>
              <button class="btn btn-primary" onclick="addRelationForPerson()">添加关系</button>
            </div>
          </details>
        </div>
      </div>

      <div id="detail-state" data-person-id={id} style="display: none;"></div>

      <div class="photo-modal" id="photo-modal" onclick="closePhotoLightbox()">
        <div class="modal-frame" onclick="event.stopPropagation()">
          <img id="photo-modal-img" alt="照片预览" />
          <button class="modal-close" onclick="closePhotoLightbox()" aria-label="关闭">×</button>
        </div>
      </div>

      {html`
<script>
  function openPhotoLightbox(el) {
    var src = el.getAttribute('data-photo');
    if (!src) return;
    document.getElementById('photo-modal-img').src = src;
    document.getElementById('photo-modal').classList.add('show');
  }
  function closePhotoLightbox() {
    document.getElementById('photo-modal').classList.remove('show');
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closePhotoLightbox();
  });
  // 头像点击：有照片则打开首图
  document.addEventListener('DOMContentLoaded', function() {
    var avatar = document.getElementById('person-avatar');
    var img = avatar && avatar.querySelector('.avatar-img');
    if (avatar && img && img.src) {
      avatar.style.cursor = 'pointer';
      avatar.onclick = function() { openPhotoLightbox({ getAttribute: function() { return img.src; } }); };
    }
  });
</script>
<script src="/assets/person-detail.js"></script>
      `}
    </Layout>
  );
}
