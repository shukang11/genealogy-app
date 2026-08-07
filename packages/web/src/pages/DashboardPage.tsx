/** @jsxImportSource hono/jsx */
/**
 * Dashboard Page — project overview with stats and quick actions.
 *
 * Data is rendered server-side from project state.
 * Redirects to /init if no project loaded.
 */

import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";
import { escapeHtml } from "../lib/util";

export default function DashboardPage() {
  const projectPath = getProjectPath();
  if (!projectPath) return null;

  const { project, error } = loadProject();
  if (!project) {
    return (
      <Layout title="总览" currentPage="dashboard">
        <div class="error-banner" style="margin: var(--space-md);">
          <i class="fa-regular fa-circle-exclamation"></i>
          项目数据校验失败，无法加载总览。
          {error ? <div style="font-size: var(--text-sm); margin-top: var(--space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }
  const meta = project.getMetadata();
  const persons = project.getPersonCount();
  const generationsCount = project.getGenerationCount();
  const relationships = project.getRelationshipCount();
  const genList = project.getGenerations();

  return (
    <Layout title="总览" currentPage="dashboard">
      <div class="page-header">
        <h1>{escapeHtml(meta.name)}</h1>
      </div>
      <p class="section-desc">{escapeHtml(meta.description ?? "暂无描述")}</p>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-regular fa-user"></i></div>
          <div class="stat-number">{persons}</div>
          <div class="stat-label">族人总数</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-regular fa-layer-group"></i></div>
          <div class="stat-number">{generationsCount}</div>
          <div class="stat-label">世代</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-regular fa-link"></i></div>
          <div class="stat-number">{relationships}</div>
          <div class="stat-label">关系</div>
        </div>
      </div>

      {genList.length > 0 && (
        <div class="gen-bar" style="display: flex; align-items: center; gap: var(--space-2xs); flex-wrap: wrap; margin-bottom: var(--space-md);">
          {genList.map((g, i) => (
            <>
              {i > 0 && <span class="gen-arrow">→</span>}
              <span class="gen-block">{escapeHtml(g.generationName || `第${g.number}世`)}</span>
            </>
          ))}
        </div>
      )}

      <h2>快捷操作</h2>
      <div class="actions-grid">
        <a href="/editor" class="action-card">
          <i class="fa-regular fa-user-plus"></i>
          新增族人
        </a>
        <a href="/validation" class="action-card">
          <i class="fa-regular fa-circle-check"></i>
          运行校验
        </a>
        <a href="/generate" class="action-card">
          <i class="fa-regular fa-file-export"></i>
          生成输出
        </a>
        <a href="/generations" class="action-card">
          <i class="fa-regular fa-layer-group"></i>
          世代管理
        </a>
      </div>
    </Layout>
  );
}
