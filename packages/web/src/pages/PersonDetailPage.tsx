/** @jsxImportSource hono/jsx */
/**
 * Person Detail Page — individual person profile with info grid and relatives.
 *
 * Data is rendered server-side from project state. Expects an `id` prop.
 */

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

export default function PersonDetailPage({ id }: { id: string }) {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="empty-state"><i class="fa-regular fa-user-slash"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  const { project, error } = loadProject();
  if (!project) {
    return (
      <Layout title="族人详情" currentPage="person-detail" activePage="persons">
        <div class="error-banner" style="margin: var(--space-md);">
          <i class="fa-regular fa-circle-exclamation"></i>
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
          <i class="fa-regular fa-user-slash"></i>
          <p>未找到该族人 · ID {escapeHtml(id)} 不存在</p>
          <a href="/persons" class="back-link" style="justify-content:center;margin-top:var(--space-md);"><i class="fa-regular fa-arrow-left"></i> 返回族人列表</a>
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

  const relativeCard = (title: string, icon: string, items: RelativeItem[]): JSX.Element | null => {
    if (items.length === 0) return null;
    return (
      <div class="card" style="margin-bottom: var(--space-sm);">
        <h3 style="font-size: var(--text-sm); color: var(--text-muted); margin-bottom: var(--space-sm);">
          <i class={icon}></i> {title}
        </h3>
        <div class="relative-list" style="display: flex; flex-wrap: wrap; gap: var(--space-2xs);">
          {items.map((item) => (
            <a href={`/person/${escapeHtml(item.person.id)}`} class="chip chip-link">
              {genderIcon(item.person.gender)}{escapeHtml(item.person.name)}
            </a>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Layout title="族人详情" currentPage="person-detail" activePage="persons">
      <div class="page-header">
        <a href="/persons" class="back-link"><i class="fa-regular fa-arrow-left"></i> 返回</a>
      </div>

      <div class="person-detail">
        <div class="card" style="margin-bottom: var(--space-md);">
          <div style="display: flex; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-md);">
            <div style="width: 48px; height: 48px; border-radius: var(--radius-full, 50%); background: var(--accent-bg, #e3f2fd); display: flex; align-items: center; justify-content: center; font-size: var(--text-lg, 1.25rem); color: var(--accent, #1565c0);">
              <i class="fa-regular fa-user"></i>
            </div>
            <div>
              <h2 style="margin: 0;">{genderIcon(person.gender)}{escapeHtml(person.name)}</h2>
              {person.courtesy_name && <span style="color: var(--text-muted); font-size: var(--text-sm);">{escapeHtml(person.courtesy_name)}</span>}
            </div>
          </div>

          <div class="info-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-sm);">
            <div class="info-item">
              <span class="info-label">字</span>
              <span class="info-value">{escapeHtml(person.courtesy_name ?? "—")}</span>
            </div>
            <div class="info-item">
              <span class="info-label">性别</span>
              <span class="info-value">{person.gender === "male" ? "男" : person.gender === "female" ? "女" : "—"}</span>
            </div>
            <div class="info-item">
              <span class="info-label">生卒</span>
              <span class="info-value">{lifeSpan(person) || "—"}</span>
            </div>
            {person.story && (
              <div class="info-item" style="grid-column: 1 / -1;">
                <span class="info-label">生平</span>
                <span class="info-value">{escapeHtml(person.story)}</span>
              </div>
            )}
          </div>
        </div>

        {relativeCard("父母", "fa-regular fa-people-arrows", parents)}
        {relativeCard("配偶", "fa-regular fa-ring", spouses)}
        {relativeCard("子女", "fa-regular fa-child", children)}
        {relativeCard("兄弟姐妹", "fa-regular fa-people-group", siblings)}
      </div>
    </Layout>
  );
}
