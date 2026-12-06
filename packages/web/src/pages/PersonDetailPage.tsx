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
import { IssueBanner } from "../components/IssueBanner";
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
  /** 覆盖默认 tag（如「嗣父」「嗣母」「兼祧」）。 */
  label?: string;
}

/** 中文数字（1–12，用于世代显示，如 第三世）。 */
const CN_NUM = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];

/** 关系方向：当前人相对对方的角色（parent=对方是当前人的长辈，child=当前人是对方的长辈…）。 */
type RelRole = "parent" | "child" | "spouse" | "sibling";

/** 关系在相对当前人下的显示 tag（父/母/夫/妻/子/女/兄弟/姐妹…）。按方向角色，而非仅按关系类型。 */
function relTag(item: RelativeItem, role: RelRole): string {
  if (item.label) return item.label;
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
  const genNum = p.generation;
  const gen = genNum == null ? "" : `第${genNum}世`;
  const life = lifeSpan(p);
  return [gen, life].filter(Boolean).join(" · ");
}

export default function PersonDetailPage({ id, added = false }: { id: string; added?: boolean }) {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="empty-state"><i class="fa-solid fa-user-slash"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  const { project, error, issues } = loadProject();
  if (!project) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="error-banner" style="margin: var(--sa-space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目文件无法加载族人详情。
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

  // 亲属视图由 core 的 relationsOfPerson 一次算出（父母双方都出、出嗣与兼祧带标签）
  const personMap = new Map(allPersons.map((p: Person) => [p.id, p]));
  const rel = project.relations(id);
  const parents: RelativeItem[] = rel.parents
    .map((p) => personMap.get(p.id))
    .filter((p): p is Person => p !== undefined)
    .map((p) => ({
      person: p,
      relation: { type: "parent_child", parent: p.id, child: id },
      label: rel.parents.find((x) => x.id === p.id)!.label,
    }));
  const spouses: RelativeItem[] = rel.spouses
    .map((sid) => personMap.get(sid))
    .filter((p): p is Person => p !== undefined)
    .map((p) => ({ person: p, relation: { type: "spouse", person1: id, person2: p.id } }));
  const children: RelativeItem[] = rel.children
    .map((c) => {
      const p = personMap.get(c.id);
      if (!p) return undefined;
      const label = c.adopted ? (p.gender === "male" ? "嗣子" : "嗣女") : undefined;
      return { person: p, relation: { type: "parent_child", parent: id, child: p.id }, label } as RelativeItem;
    })
    .filter((x): x is RelativeItem => x !== undefined);
  const siblings: RelativeItem[] = rel.siblings
    .map((sid) => personMap.get(sid))
    .filter((p): p is Person => p !== undefined)
    .map((p) => ({ person: p, relation: { type: "sibling", person1: id, person2: p.id } }));
  // ── 生卒展示（对齐原型：原文为主，公历年为辅） ──
  const years = lifeSpan(person); // "1855 — 1926"
  const eraText = [person.birth_text, person.death_text].filter(Boolean).join("–"); // 朝代纪年原文
  const headerLife = eraText && years ? `${eraText}（${years}）` : (eraText || years || "生卒不详");
  const infoLife = [person.birth_text, person.death_text].filter(Boolean).join(" · ") || years || "—";
  const courtesy = (person.courtesy_name ?? "").replace(/^字/, ""); // 信息卡去「字」前缀
  const genNum = person.generation;
  const genText = genNum == null ? "—" : `第${CN_NUM[genNum] ?? genNum}世`;

  const relSections: Array<{ title: string; icon: string; items: RelativeItem[]; role: RelRole }> = [
    { title: "父母", icon: "fa-solid fa-people-arrows", items: parents, role: "parent" },
    { title: "配偶", icon: "fa-solid fa-ring", items: spouses, role: "spouse" },
    { title: "子女", icon: "fa-solid fa-child", items: children, role: "child" },
    { title: "兄弟姐妹", icon: "fa-solid fa-people-group", items: siblings, role: "sibling" },
  ].filter((s) => s.items.length > 0);

  const relItem = (item: RelativeItem, role: RelRole) => {
    const rel = item.relation;
    const canDelete =
      rel.type === "spouse" ||
      (rel.type === "parent_child" && item.label !== "嗣子" && item.label !== "嗣女");
    return (
      <div class="relation-item">
        <span class="rel-name"><a href={`/person/${escapeHtml(item.person.id)}`}>{genderIcon(item.person.gender)}{escapeHtml(item.person.name)}</a></span>
        <span class="rel-tag">{relTag(item, role)}</span>
        <span class="rel-meta">{relMeta(item)}</span>
        {canDelete && (
          <button
            type="button"
            class="rel-delete"
            title="删除这条关系"
            aria-label="删除这条关系"
            data-rel-type={rel.type}
            data-person1={rel.type === "spouse" ? rel.person1 : undefined}
            data-person2={rel.type === "spouse" ? rel.person2 : undefined}
            data-parent={rel.type === "parent_child" ? rel.parent : undefined}
            data-child={rel.type === "parent_child" ? rel.child : undefined}
            onclick="deleteRelative(this)"
          >
            ×
          </button>
        )}
      </div>
    );
  };

  const commandBar = (
    <>
      <div class="command-left">
        <a href="/persons" class="back-link"><i class="fa-solid fa-arrow-left"></i> 族人</a>
        <h1>{genderIcon(person.gender)}{escapeHtml(person.name)}</h1>
        {courtesy ? <span class="command-count">字{courtesy}</span> : null}
        <span class="command-count">{genText} · {headerLife}</span>
      </div>
      <div class="command-actions">
        <a href={`/editor?id=${encodeURIComponent(id)}`} class="btn btn-primary">
          <i class="fa-solid fa-pen-to-square"></i> 编辑资料
        </a>
      </div>
    </>
  );

  return (
    <Layout title="族人详情" currentPage="person-detail" activePage="persons" commandBar={commandBar}>
      <div class="detail-page">
      <IssueBanner issues={issues} />

      {added && (
        <div class="success-banner" id="added-banner" style="margin-bottom: var(--sa-space-md); flex-wrap: wrap;">
          <i class="fa-solid fa-circle-check"></i>
          <div style="flex: 1; min-width: 200px;">
            <strong>已添加。可继续添加配偶/子女</strong>
            <div style="display: flex; gap: var(--sa-space-2xs); flex-wrap: wrap; margin-top: var(--sa-space-2xs);">
              <button type="button" class="btn btn-sm" onclick="openRelativeModal('spouse')">
                <i class="fa-solid fa-plus"></i> 添加配偶
              </button>
              <button type="button" class="btn btn-sm" onclick="openRelativeModal('child')">
                <i class="fa-solid fa-plus"></i> 添加子女
              </button>
            </div>
          </div>
        </div>
      )}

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
            <div class="life">{genText} · {headerLife}</div>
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

          <div class="card" id="relation-manager">
            <div class="card-title"><i class="fa-solid fa-people-arrows"></i> 亲属关系</div>
            <div class="relation-actions">
              <button
                type="button"
                class="btn btn-sm"
                data-kind="parent"
                disabled={genNum <= 1}
                title={genNum <= 1 ? "第 1 世没有上一世" : "添加父亲或母亲"}
                onclick="openRelativeModal('parent')"
              >
                <i class="fa-solid fa-plus"></i> 父亲
              </button>
              <button type="button" class="btn btn-sm" data-kind="spouse" onclick="openRelativeModal('spouse')">
                <i class="fa-solid fa-plus"></i> 配偶
              </button>
              <button type="button" class="btn btn-sm" data-kind="child" onclick="openRelativeModal('child')">
                <i class="fa-solid fa-plus"></i> 子女
              </button>
            </div>
            {relSections.length === 0 ? (
              <div class="relations-empty"><i class="fa-solid fa-people-arrows" style="margin-right:0.4rem;"></i>暂无亲属记录 · 可用上方按钮添加</div>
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

      <div
        id="relative-state"
        data-anchor-id={id}
        data-anchor-name={person.name}
        data-anchor-gen={genNum ?? ""}
        data-anchor-sex={person.gender ?? ""}
        style="display: none;"
      ></div>

      <div class="modal-overlay" id="relative-modal" role="dialog" aria-modal="true" aria-labelledby="relative-modal-title">
        <div class="modal-box modal-md">
          <h3 id="relative-modal-title">添加亲属</h3>
          <p class="modal-desc" id="relative-modal-desc"></p>

          <div class="form-group">
            <div class="field">
              <label>方式</label>
              <div class="relative-mode-row" style="margin-bottom: 0;">
                <label><input type="radio" name="relative-mode" value="new" checked /> 新建族人</label>
                <label><input type="radio" name="relative-mode" value="existing" /> 选择已有</label>
              </div>
            </div>
          </div>

          <div id="relative-new-fields">
            <div class="form-row">
              <div class="field">
                <label for="relative-name">姓名 *</label>
                <input type="text" id="relative-name" class="input" />
              </div>
              <div class="field">
                <label for="relative-sex">性别 *</label>
                <select id="relative-sex" class="input">
                  <option value="">—</option>
                  <option value="m">男</option>
                  <option value="f">女</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label for="relative-generation">世代</label>
                <input type="text" id="relative-generation" class="input" readonly />
              </div>
              <div class="field">
                <label for="relative-order">排行</label>
                <input type="number" id="relative-order" class="input" min="1" />
                <p class="field-hint" id="relative-order-hint"></p>
              </div>
            </div>
            <div class="field">
              <label for="relative-note">备注</label>
              <input type="text" id="relative-note" class="input" placeholder="可选，如 继子、养女、入赘…" />
            </div>
            <div class="field" id="relative-married-wrap" style="display: none;">
              <label for="relative-married-to">出嫁</label>
              <input type="text" id="relative-married-to" class="input" placeholder="如 王守义" />
            </div>
          </div>

          <div id="relative-existing-fields" style="display: none;">
            <div class="field">
              <label for="relative-search">搜索族人</label>
              <input type="text" id="relative-search" class="input" placeholder="姓名 / ID / 字 / 父名" />
            </div>
            <div id="relative-search-results" class="relative-search-results"></div>
            <p class="field-hint" id="relative-selected"></p>
          </div>

          <p class="modal-error" id="relative-error"></p>
          <div id="relative-recent"></div>

          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" onclick="closeRelativeModal()">取消</button>
            <button type="button" class="btn" id="relative-save-continue" style="display: none;" onclick="saveRelative(true)">
              保存并继续
            </button>
            <button type="button" class="btn btn-primary" id="relative-save" onclick="saveRelative(false)">保存</button>
          </div>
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
<script src="/assets/person-relations.js"></script>
      `}
    </Layout>
  );
}

