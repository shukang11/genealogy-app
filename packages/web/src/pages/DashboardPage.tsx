/** @jsxImportSource hono/jsx */
/**
 * Dashboard Page — project overview with stats, validation status,
 * data quality row, generation chain, and quick actions.
 *
 * Data is rendered server-side from project state.
 * Redirects to /init if no project loaded.
 */

import { Layout } from "../components/Layout";
import { IssueBanner } from "../components/IssueBanner";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";
import { escapeHtml } from "../lib/util";
import { generationLabel } from "@genealogy/core";
import { statSync } from "node:fs";
import { join } from "node:path";

/** "上次生成" from the output directory mtime, or "尚未生成" when absent. */
function lastGeneratedText(projectPath: string): string {
  try {
    const mtime = statSync(join(projectPath, "output")).mtime;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const hm = `${pad(mtime.getHours())}:${pad(mtime.getMinutes())}`;
    if (mtime.toDateString() === now.toDateString()) return `今日 ${hm}`;
    return `${mtime.getFullYear()}-${pad(mtime.getMonth() + 1)}-${pad(mtime.getDate())} ${hm}`;
  } catch {
    return "尚未生成";
  }
}

export default function DashboardPage() {
  const projectPath = getProjectPath();
  if (!projectPath) return null;

  const { project, error, issues } = loadProject();
  if (!project) {
    return (
      <Layout title="总览" currentPage="dashboard">
        <div class="error-banner" style="margin: var(--sa-space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目文件无法加载总览。
          {error ? <div style="font-size: var(--sa-text-sm); margin-top: var(--sa-space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }
  const meta = project.getMetadata();
  const persons = project.getPersonCount();
  const generationsCount = project.getGenerationCount();
  const relationships = project.getRelationshipCount();
  const genList = project.getGenerations();

  // 校验结果（load 已保证无 error；warning 仍可能存在）
  const results = project.getValidationResults();
  const errorCount = results.filter((r) => r.type === "error").length;
  const warningCount = results.filter((r) => r.type === "warning").length;

  // 孤儿节点：没有任何父母关系的族人
  const allPersons = project.getAllPersons();
  const allRelationships = project.getAllRelationships();
  const childIds = new Set<string>();
  for (const rel of allRelationships) {
    if (rel.type === "parent_child" && rel.child) childIds.add(rel.child);
    else if (rel.type === "adoption" && rel.child) childIds.add(rel.child);
    else if (rel.type === "adoption_out" && rel.adoptive_child) childIds.add(rel.adoptive_child);
  }
  const orphanCount = allPersons.filter((p) => !childIds.has(p.id)).length;

  const storyCount = allPersons.filter((p) => p.story).length;
  const adoptionCount = allRelationships.filter(
    (r) => r.type === "adoption" || r.type === "adoption_out",
  ).length;

  let genSpan = "";
  if (genList.length > 0) {
    const first = genList[0];
    const last = genList[genList.length - 1];
    genSpan =
      first === last ? first.generationName : `${first.generationName}至${last.generationName}`;
  }

  const hasWarnings = warningCount > 0;
  const qualityClass = (v: number, warnKind: "warn" | "bad") =>
    v === 0 ? "good" : warnKind;

  return (
    <Layout title="总览" currentPage="dashboard">
      <IssueBanner issues={issues} />
      <div class="page-header">
        <div>
          <h1>{escapeHtml(meta.name)}</h1>
          <div class="meta">
            <span>{escapeHtml(meta.name)} · 续修于丙午年</span>
            {meta.version ? (
              <span class="tag">v{escapeHtml(meta.version.replace(/^v/, ""))}</span>
            ) : null}
            <span>上次生成: {lastGeneratedText(projectPath)}</span>
          </div>
        </div>
      </div>
      <p class="section-desc">{escapeHtml(meta.description ?? "暂无描述")}</p>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-number">{persons}</div>
          <div class="stat-label">收录族人</div>
          {storyCount > 0 ? <div class="stat-sub">含 {storyCount} 篇生平故事</div> : null}
        </div>
        <div class="stat-card">
          <div class="stat-number">{generationsCount}</div>
          <div class="stat-label">世代</div>
          {genSpan ? <div class="stat-sub">{escapeHtml(genSpan)}</div> : null}
        </div>
        <div class="stat-card">
          <div class="stat-number">{relationships}</div>
          <div class="stat-label">关系记录</div>
          {adoptionCount > 0 ? <div class="stat-sub">含 {adoptionCount} 条出嗣</div> : null}
        </div>
      </div>

      <a href="/validation" class={`status-banner ${errorCount > 0 || hasWarnings ? "warn" : "pass"}`}>
        <i class={`fa-solid ${errorCount > 0 ? "fa-circle-xmark" : "fa-circle-check"}`}></i>
        {errorCount > 0
          ? `当前有 ${errorCount} 条校验错误 — 页面仍可读，生成会被严格校验拦住`
          : hasWarnings
            ? `当前校验通过 — ${warningCount} 项警告`
            : "当前校验通过 — 三层验证全部通过，0 项错误"}
        <span class="status-meta">点击查看校验详情 →</span>
      </a>

      <div class="quality-row">
        <a href="/validation" class="quality-item">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span class="qlabel">孤儿节点</span>
          <span class={`qval ${qualityClass(orphanCount, "warn")}`}>{orphanCount}</span>
        </a>
        <a href="/validation" class="quality-item">
          <i class="fa-solid fa-circle-xmark"></i>
          <span class="qlabel">校验错误</span>
          <span class={`qval ${qualityClass(errorCount, "bad")}`}>{errorCount}</span>
        </a>
        <a href="/validation" class="quality-item">
          <i class="fa-solid fa-circle-exclamation"></i>
          <span class="qlabel">校验警告</span>
          <span class={`qval ${qualityClass(warningCount, "warn")}`}>{warningCount}</span>
        </a>
      </div>

      {genList.length > 0 && (
        <div class="gen-bar">
          {genList.map((g, i) => (
            <>
              {i > 0 && <span class="gen-arrow">→</span>}
              <a href={`/persons?gen=${g.number}`} class="gen-block">
                {escapeHtml(generationLabel(g.number, g.generationName))}
              </a>
            </>
          ))}
        </div>
      )}

      <h2>快捷操作</h2>
      <div class="actions-grid">
        <a href="/editor" class="action-card">
          <div class="icon-box"><i class="fa-regular fa-user"></i></div>
          <div class="action-text">
            <h4>新增族人</h4>
            <p>添加一位新的家族成员</p>
          </div>
        </a>
        <a href="/validation" class="action-card">
          <div class="icon-box"><i class="fa-regular fa-circle-check"></i></div>
          <div class="action-text">
            <h4>校验数据</h4>
            <p>三层递进验证，检查数据完整性</p>
          </div>
        </a>
        <a href="/generate" class="action-card">
          <div class="icon-box"><i class="fa-regular fa-file-lines"></i></div>
          <div class="action-text">
            <h4>生成输出</h4>
            <p>将编纂数据编译为 HTML 族谱</p>
          </div>
        </a>
        <a href="/generations" class="action-card">
          <div class="icon-box"><i class="fa-regular fa-object-group"></i></div>
          <div class="action-text">
            <h4>世代管理</h4>
            <p>查看与管理世代结构</p>
          </div>
        </a>
      </div>
    </Layout>
  );
}
