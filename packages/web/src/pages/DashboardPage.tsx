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
import { readJournalEvents } from "../lib/journal";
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

  const allPersons = project.getAllPersons();
  const missingParentCount = results.filter(
    (r) => r.type === "error" && r.message.includes("没有父"),
  ).length;
  const storyCount = allPersons.filter((p) => p.story).length;

  const hasWarnings = warningCount > 0;

  const actionLabel: Record<string, string> = {
    "person.add": "新增",
    "person.update": "修改",
    "person.delete": "删除",
    "relation.add": "加关系",
    "relation.remove": "删关系",
  };
  const recent = readJournalEvents(projectPath)
    .filter((e) => e.type === "mutation" && actionLabel[e.action])
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, 4);
  const timeShort = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const commandBar = (
    <>
      <div class="command-left">
        <span class="command-crumb">样例 / 总览</span>
        <h1>{escapeHtml(meta.name)}</h1>
        <span class="command-count">
          {persons} 人 · {generationsCount} 世
        </span>
      </div>
      <div class="command-actions">
        <a href="/new" class="btn btn-primary"><i class="fa-solid fa-plus"></i> 新增族人</a>
        {missingParentCount > 0 ? (
          <a href="/validation" class="btn"><i class="fa-solid fa-link-slash"></i> 去修缺父</a>
        ) : null}
        <a href="/generate" class="btn"><i class="fa-regular fa-file-lines"></i> 生成谱牒</a>
      </div>
    </>
  );

  return (
    <Layout title="总览" currentPage="dashboard" commandBar={commandBar}>
      <IssueBanner issues={issues} />

      {meta.description ? <p class="section-desc">{escapeHtml(meta.description)}</p> : null}

      <div class="metric-strip">
        <div class="metric"><strong>{persons}</strong><span>族人</span></div>
        <div class="metric"><strong>{generationsCount}</strong><span>世代</span></div>
        <div class="metric"><strong>{relationships}</strong><span>关系</span></div>
        <div class="metric"><strong>{storyCount}</strong><span>生平</span></div>
        <div class="metric metric-text"><span>上次生成</span><strong>{lastGeneratedText(projectPath)}</strong></div>
      </div>

      <div class="dashboard-columns">
        <section class="card dashboard-panel">
          <div class="card-title"><i class="fa-regular fa-circle-check"></i> 待办与健康</div>
          <div class="todo-list">
            <a href="/validation" class={`todo-item ${missingParentCount > 0 ? "warn" : "good"}`}>
              <span class="todo-label">孤儿 / 缺父</span>
              <span class="todo-value">{missingParentCount}</span>
              <span class="todo-action">{missingParentCount > 0 ? "去修 →" : "正常"}</span>
            </a>
            <a href="/validation" class={`todo-item ${errorCount > 0 ? "bad" : "good"}`}>
              <span class="todo-label">校验错误</span>
              <span class="todo-value">{errorCount}</span>
              <span class="todo-action">{errorCount > 0 ? "去修 →" : "正常"}</span>
            </a>
            <a href="/validation" class={`todo-item ${warningCount > 0 ? "warn" : "good"}`}>
              <span class="todo-label">校验警告</span>
              <span class="todo-value">{warningCount}</span>
              <span class="todo-action">{warningCount > 0 ? "查看 →" : "正常"}</span>
            </a>
          </div>
          <p class={`dashboard-health ${errorCount > 0 || hasWarnings ? "warn" : "good"}`}>
            {errorCount > 0
              ? `页面仍可读；生成/导出会被 ${errorCount} 条错误拦住。`
              : hasWarnings
                ? `当前校验通过，有 ${warningCount} 项警告。`
                : "当前校验通过 — 0 错误 / 0 警告。"}
          </p>
        </section>

        <section class="card dashboard-panel">
          <div class="card-title"><i class="fa-regular fa-clock"></i> 最近编辑</div>
          {recent.length === 0 ? (
            <p class="dashboard-empty">还没有本地操作记录。</p>
          ) : (
            <ul class="recent-list">
              {recent.map((e) => (
                <li>
                  <span class="recent-action">{actionLabel[e.action]}</span>
                  <span class="recent-name">
                    {escapeHtml(e.target?.name ?? e.target?.id ?? "—")}
                  </span>
                  <span class="recent-time">{timeShort(e.ts)}</span>
                </li>
              ))}
            </ul>
          )}
          <a href="/activity" class="dashboard-more">查看全部活动 →</a>
        </section>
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
    </Layout>
  );
}

