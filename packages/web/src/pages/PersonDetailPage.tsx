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

/** 中文数字（1–12，用于世代显示，如 第三世）。 */
const CN_NUM = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];

/** 关系方向：当前人相对对方的角色（parent=对方是当前人的长辈，child=当前人是对方的长辈…）。 */
type RelRole = "parent" | "child" | "spouse" | "sibling";

/** 关系在相对当前人下的显示 tag（父/母/夫/妻/子/女/兄弟/姐妹…）。按方向角色，而非仅按关系类型。 */
function relTag(item: RelativeItem, role: RelRole): string {
  const g = item.person.gender;
  switch (role) {
    case "parent":
      return g === "male" ? "父" : "母";
    case "child": {
      // 原型风格：子女优先用排行（长子/次子/长女…），否则按性别 子/女
      const order = item.person.birth_order_text;
      return order || (g === "male" ? "子" : "女");
    }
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
        <div class="error-banner" style="margin: var(--sa-space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目数据校验失败，无法加载族人详情。
          {error ? <div style="font-size: var(--sa-text-sm); margin-top: var(--sa-space-sm);">{escapeHtml(error)}</div> : null}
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
          <a href="/persons" class="back-link" style="justify-content:center;margin-top:var(--sa-space-md);"><i class="fa-solid fa-arrow-left"></i> 返回族人列表</a>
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
      // 仅当前人参与该配偶关系时才记录，避免污染他人页面
      if (rel.person1 === id || rel.person2 === id) {
        const otherId = rel.person1 === id ? rel.person2 : rel.person1;
        const sp = personMap.get(otherId);
        if (sp) spouses.push({ person: sp, relation: rel });
      }
    } else if (rel.type === "sibling") {
      if (rel.person1 === id || rel.person2 === id) {
        const otherId = rel.person1 === id ? rel.person2 : rel.person1;
        const sb = personMap.get(otherId);
        if (sb) siblings.push({ person: sb, relation: rel });
      }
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

  // ── 生卒展示（对齐原型：原文为主，公历年为辅） ──
  const years = lifeSpan(person); // "1855 — 1926"
  const eraText = [person.birth_text, person.death_text].filter(Boolean).join("–"); // 朝代纪年原文
  const headerLife = eraText && years ? `${eraText}（${years}）` : (eraText || years || "生卒不详");
  const infoLife = [person.birth_text, person.death_text].filter(Boolean).join(" · ") || years || "—";
  const courtesy = (person.courtesy_name ?? "").replace(/^字/, ""); // 信息卡去「字」前缀
  const genNum = genOf(person.id);
  const genText = Number.isNaN(genNum) ? "—" : `第${CN_NUM[genNum] ?? genNum}世（gen${String(genNum).padStart(2, "0")}）`;

  const relSections: Array<{ title: string; icon: string; items: RelativeItem[]; role: RelRole }> = [
    { title: "父母", icon: "fa-solid fa-people-arrows", items: parents, role: "parent" },
    { title: "配偶", icon: "fa-solid fa-ring", items: spouses, role: "spouse" },
    { title: "子女", icon: "fa-solid fa-child", items: children, role: "child" },
    { title: "兄弟姐妹", icon: "fa-solid fa-people-group", items: siblings, role: "sibling" },
  ].filter((s) => s.items.length > 0);

  const relItem = (item: RelativeItem, role: RelRole) => (
    <div class="relation-item">
      <span class="rel-name"><a href={`/person/${escapeHtml(item.person.id)}`}>{genderIcon(item.person.gender)}{escapeHtml(item.person.name)}</a></span>
      <span class="rel-tag">{relTag(item, role)}</span>
      <span class="rel-meta">{relMeta(item)}</span>
    </div>
  );

  return (
    <Layout title="族人详情" currentPage="person-detail" activePage="persons">
      <div class="detail-page">
      <div class="page-header">
        <a href="/persons" class="back-link"><i class="fa-solid fa-arrow-left"></i> 族人列表</a>
      </div>

      <div style="display: flex; gap: var(--sa-space-sm); margin-bottom: var(--sa-space-md);">
        <a href={`/editor?id=${encodeURIComponent(id)}`} class="btn btn-primary">
          <i class="fa-solid fa-pen-to-square"></i> 编辑资料
        </a>
      </div>

      <div class="person-detail">
        <div class="person-header">
          <div
            class={Array.isArray(person.photos) && person.photos.length > 0 ? "person-avatar has-photo" : "person-avatar"}
            id="person-avatar"
          >
            <span class="avatar-fallback"><i class="fa-solid fa-user" aria-hidden="true"></i></span>
            {Array.isArray(person.photos) && person.photos.length > 0 && (
              <img class="avatar-img" src={`/project-resources/${encodeURIComponent(String(person.photos[0]).replace(/^resources\//, ""))}`} alt="" onerror="handleAvatarError(this)" />
            )}
          </div>
          <div class="person-title">
            <div class="name">
              {genderIcon(person.gender)}{escapeHtml(person.name)}
              {person.courtesy_name && <span class="zi">{escapeHtml(person.courtesy_name)}</span>}
            </div>
            <div class="life">{headerLife}</div>
            <div><span class="id-tag">{escapeHtml(person.id)}</span></div>
          </div>
        </div>

        <div class="detail-columns">
          <div class="card">
            <div class="card-title"><i class="fa-regular fa-address-card"></i> 基本信息</div>
            <div class="info-fields">
              <div class="info-field"><div class="f-label">ID</div><div class="f-value mono">{escapeHtml(person.id)}</div></div>
              <div class="info-field"><div class="f-label">世代</div><div class="f-value">{genText}</div></div>
              <div class="info-field"><div class="f-label">性别</div><div class="f-value">{person.gender === "male" ? "男" : person.gender === "female" ? "女" : "—"}</div></div>
              <div class="info-field"><div class="f-label">排行</div><div class="f-value">{escapeHtml(person.birth_order_text ?? (person.birth_order != null ? `${person.birth_order}` : "—"))}</div></div>
              <div class="info-field"><div class="f-label">字</div><div class="f-value">{escapeHtml(courtesy) || "—"}</div></div>
              <div class="info-field"><div class="f-label">生卒</div><div class="f-value">{escapeHtml(infoLife)}</div></div>
              {person.married_to && (
                <div class="info-field"><div class="f-label">出嫁</div><div class="f-value">{escapeHtml(person.married_to)}</div></div>
              )}
            </div>

            {person.story && (
              <div class="story-block">
                <div class="story-label"><i class="fa-regular fa-note-sticky"></i> 生平</div>
                <div class="story">{escapeHtml(person.story)}</div>
              </div>
            )}

            <div class="photos-block">
              <div class="photos-label"><i class="fa-regular fa-images"></i> 照片</div>
              {Array.isArray(person.photos) && person.photos.length > 0 ? (
                <div class="photo-row">
                  {person.photos.map((p: string) => {
                    const displayPath = p.replace(/^resources\//, "");
                    return (
                      <a href="javascript:void(0)" class="photo-item" data-photo={`/project-resources/${encodeURIComponent(displayPath)}`} onclick="openPhotoLightbox(this)">
                        <i class="fa-solid fa-image photo-item-placeholder" aria-hidden="true"></i>
                        <img src={`/project-resources/${encodeURIComponent(displayPath)}`} class="photo-thumb" loading="lazy" onerror="handlePhotoError(this)" />
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div class="photos-empty"><i class="fa-solid fa-image" aria-hidden="true"></i> 暂无照片</div>
              )}
            </div>
          </div>

          <div class="card">
            <div class="card-title"><i class="fa-solid fa-people-arrows"></i> 亲属关系</div>
            {relSections.length === 0 ? (
              <div class="relations-empty"><i class="fa-solid fa-people-arrows" style="margin-right:0.4rem;"></i>暂无亲属记录 · 可在编辑页登记关系</div>
            ) : (
              relSections.map((s, idx) => (
                <div>
                  {idx > 0 && <div class="separator"></div>}
                  <div class="relation-section">
                    <div class="relation-label"><i class={s.icon}></i> {s.title}</div>
                    {s.items.map((item) => relItem(item, s.role))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      </div>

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
  // 头像图片缺失/加载失败 → 回退到姓氏占位图标，禁用点击
  function handleAvatarError(img) {
    var avatar = img.parentNode;
    avatar.classList.remove('has-photo');
    avatar.onclick = null;
    avatar.style.cursor = '';
  }
  // 照片缩略图缺失/加载失败 → 显示占位图标，禁用点击（不打开破图灯箱）
  function handlePhotoError(img) {
    var item = img.parentNode;
    img.remove();
    if (item && item.removeAttribute) {
      item.removeAttribute('data-photo');
      item.style.cursor = 'default';
    }
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closePhotoLightbox();
  });
  // 头像点击：有照片且已成功加载则打开首图
  document.addEventListener('DOMContentLoaded', function() {
    var avatar = document.getElementById('person-avatar');
    var img = avatar && avatar.querySelector('.avatar-img');
    if (avatar && img && img.src && avatar.classList.contains('has-photo')) {
      avatar.style.cursor = 'pointer';
      avatar.onclick = function() { openPhotoLightbox({ getAttribute: function() { return img.src; } }); };
    }
  });
</script>
      `}
    </Layout>
  );
}
