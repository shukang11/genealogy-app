/** @jsxImportSource hono/jsx */
/**
 * Activity Page — 本地操作日志的统计、时间线与会话回放。
 *
 * 数据来自项目目录的 `data/logs/journal-YYYYMMDD.jsonl`，服务端读盘后渲染。
 * 回放是纯前端步骤切换（不引依赖），页面本身不写任何数据。
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { escapeHtml } from "../lib/util";
import {
  computeJournalStats,
  localDay,
  readJournalEvents,
  type JournalEvent,
  type JournalEventType,
  type SessionStats,
} from "../lib/journal";

export interface ActivityPageProps {
  session?: string;
  action?: string;
  type?: string;
  date?: string;
}

const ACTION_LABELS: Record<string, string> = {
  "person.add": "加人",
  "person.update": "改人",
  "person.delete": "删人",
  "relation.add": "加关系",
  "relation.remove": "删关系",
  "page.view": "页面浏览",
  "form.open": "打开表单",
  "form.submit": "提交表单",
  "form.cancel": "取消表单",
  search: "搜索",
  filter: "筛选",
  relation_flow_start: "开始登记关系",
  validation_run: "运行校验",
};

const TYPE_LABELS: Record<string, string> = {
  mutation: "数据修改",
  ui: "界面",
  validate: "校验",
  export: "导出",
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

function typeBadge(type: string): string {
  if (type === "mutation") return "badge badge--warning";
  if (type === "validate" || type === "export") return "badge badge--success";
  return "badge badge--neutral";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 本地时间 `MM-DD HH:mm:ss`（历史文件跨年时仍能读）。 */
function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function targetText(event: JournalEvent): string {
  const target = event.target;
  if (!target) return "";
  const parts: string[] = [];
  if (target.name) parts.push(target.name);
  if (target.id) parts.push(target.id);
  if (typeof target.generation === "number") parts.push(`第${target.generation}世`);
  return parts.join(" · ");
}

function primitiveText(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value.length > 80 ? `${value.slice(0, 80)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((v) => primitiveText(v)).join("、");
  try {
    const text = JSON.stringify(value);
    return text.length > 110 ? `${text.slice(0, 110)}…` : text;
  } catch {
    return String(value);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

interface DiffRow {
  key: string;
  before: unknown;
  after: unknown;
}

function diffRows(before: unknown, after: unknown): DiffRow[] {
  const b = asRecord(before);
  const a = asRecord(after);
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const rows: DiffRow[] = [];
  for (const key of keys) {
    if (JSON.stringify(b[key]) === JSON.stringify(a[key])) continue;
    rows.push({ key, before: b[key], after: a[key] });
  }
  return rows;
}

function SessionSummary({ stat }: { stat: SessionStats | undefined }) {
  if (!stat) return null;
  return (
    <div class="stats-grid" style="margin-top: var(--sa-space-md);">
      <div class="stat-card">
        <div class="stat-number">{stat.events}</div>
        <div class="stat-label">事件</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">{stat.editedPersons}</div>
        <div class="stat-label">编辑人数</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">{stat.relationAdds}</div>
        <div class="stat-label">加关系</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">{formatMs(stat.durationMs)}</div>
        <div class="stat-label">持续时间</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">{stat.failures}</div>
        <div class="stat-label">失败</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">{formatTime(stat.start).slice(0, 5)}</div>
        <div class="stat-label">开始</div>
      </div>
    </div>
  );
}

export default function ActivityPage({ session, action, type, date }: ActivityPageProps) {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="活动" currentPage="activity">
        <div class="empty-state">
          <i class="fa-regular fa-clock"></i>
          <p>请先加载项目后查看活动记录</p>
        </div>
      </Layout>
    );
  }

  const allEvents = readJournalEvents(projectPath);
  const stats = computeJournalStats(allEvents);

  if (allEvents.length === 0) {
    return (
      <Layout title="活动" currentPage="activity">
        <div class="page-header">
          <h1>活动</h1>
          <div class="meta"><span>维护台操作日志</span></div>
        </div>
        <div class="empty-state">
          <i class="fa-regular fa-clock"></i>
          <p>还没有操作记录，去 /editor 试一下</p>
          <a href="/editor" class="btn btn-primary" style="margin-top: var(--sa-space-md);">
            <i class="fa-solid fa-user-plus"></i> 去编辑器
          </a>
        </div>
      </Layout>
    );
  }

  const filtered = allEvents
    .filter((e) => (session ? e.session === session : true))
    .filter((e) => (type ? e.type === type : true))
    .filter((e) => (action ? e.action === action : true))
    .filter((e) => (date ? localDay(e.ts) === date : true))
    .sort((a, b) => b.ts.localeCompare(a.ts) || b.id.localeCompare(a.id));

  const timeline = filtered.slice(0, 200);
  const replayEvents = session
    ? allEvents
        .filter((e) => e.session === session)
        .sort((a, b) => a.ts.localeCompare(b.ts) || a.id.localeCompare(b.id))
    : [];
  const sessionStat = session
    ? stats.sessions.find((s) => s.session === session)
    : undefined;

  const sessions = stats.sessions.slice(0, 50);

  return (
    <Layout title="活动" currentPage="activity">
      <div class="page-header">
        <div>
          <h1>活动</h1>
          <div class="meta">
            <span>共 <span class="num-em">{stats.total}</span> 条操作 · 今日 <span class="num-em">{stats.today}</span> 条</span>
          </div>
        </div>
        <div class="page-header-right">
          <a href="/editor" class="add-btn"><i class="fa-solid fa-user-plus"></i> 去编辑器</a>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-number">{stats.total}</div>
          <div class="stat-label">总操作数</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">{stats.today}</div>
          <div class="stat-label">今日操作</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">{stats.ok} / {stats.failed}</div>
          <div class="stat-label">成功 / 失败</div>
          <div class="stat-sub">成功率 {percent(stats.successRate)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">{formatMs(stats.efficiency.formOpenToSubmitMs.median)}</div>
          <div class="stat-label">平均加人耗时</div>
          <div class="stat-sub">打开表单 → 提交 · {stats.efficiency.formOpenToSubmitMs.count} 次</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">{formatMs(stats.efficiency.personAddToRelationMs.median)}</div>
          <div class="stat-label">加人后挂关系中位间隔</div>
          <div class="stat-sub">样本 {stats.efficiency.personAddToRelationMs.count} 次</div>
        </div>
        <div class="stat-card">
          <div class="stat-number">{percent(stats.efficiency.formCancelRate)}</div>
          <div class="stat-label">表单取消率</div>
          <div class="stat-sub">提交 {stats.efficiency.formSubmits} · 取消 {stats.efficiency.formCancels}</div>
        </div>
      </div>

      <p class="section-desc">
        每条加人平均挂 {stats.efficiency.relationsPerPersonAdd.toFixed(2)} 条关系 ·
        校验失败 {stats.efficiency.validationFailures} 次 ·
        成功 {stats.ok} / 失败 {stats.failed}
      </p>

      {stats.generations.length > 0 ? (
        <p class="section-desc">
          世代编辑：
          {stats.generations
            .map((g) => `第${g.generation}世 ${g.edits} 次 / ${g.persons} 人`)
            .join(" · ")}
        </p>
      ) : null}

      <h2>会话</h2>
      {sessions.length === 0 ? (
        <p class="section-desc">还没有会话记录。</p>
      ) : (
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>开始</th>
                <th>事件</th>
                <th>编辑人数</th>
                <th>加关系</th>
                <th>持续</th>
                <th class="col-actions"></th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr class={s.session === session ? "session-row active" : "session-row"}>
                  <td>{formatTime(s.start)}</td>
                  <td>{s.events}</td>
                  <td>{s.editedPersons}</td>
                  <td>{s.relationAdds}</td>
                  <td>{formatMs(s.durationMs)}</td>
                  <td class="col-actions">
                    <a
                      href={`/activity?session=${encodeURIComponent(s.session)}`}
                      class="row-btn"
                    >
                      <i class="fa-solid fa-play"></i> 回放
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {session && (
        <section id="replay" style="margin-top: var(--sa-space-xl);">
          <div class="page-header">
            <div>
              <h2>会话回放</h2>
              <div class="meta">
                <span>{escapeHtml(session)}</span>
                {sessionStat ? <span>{formatTime(sessionStat.start)} 起</span> : null}
              </div>
            </div>
            <div class="page-header-right">
              <a href={filterHref({ type, action, date })} class="btn btn-sm btn-ghost">
                <i class="fa-solid fa-xmark"></i> 退出回放
              </a>
            </div>
          </div>

          {replayEvents.length === 0 ? (
            <p class="section-desc">该会话没有可回放的事件。</p>
          ) : (
            <>
              <div class="replay-controls">
                <button type="button" class="btn btn-sm" id="replay-prev" onclick="replayPrev()">
                  <i class="fa-solid fa-chevron-left"></i> 上一步
                </button>
                <button type="button" class="btn btn-sm" id="replay-next" onclick="replayNext()">
                  下一步 <i class="fa-solid fa-chevron-right"></i>
                </button>
                <button type="button" class="btn btn-sm btn-primary" id="replay-play" onclick="replayToggle()">
                  <i class="fa-solid fa-play"></i> 自动播放
                </button>
                <span class="replay-cursor" id="replay-cursor">1 / {replayEvents.length}</span>
              </div>

              <div class="replay-steps">
                {replayEvents.map((event, index) => {
                  const rows = diffRows(event.before, event.after).slice(0, 12);
                  return (
                    <article
                      class={index === 0 ? "replay-step active" : "replay-step"}
                      data-index={String(index)}
                    >
                      <div class="replay-step-head">
                        <span class="replay-index">{index + 1}</span>
                        <span class={typeBadge(event.type)}>{typeLabel(event.type)}</span>
                        <strong>{actionLabel(event.action)}</strong>
                        <code class="replay-code">{escapeHtml(event.action)}</code>
                        <time>{formatTime(event.ts)}</time>
                        <span class={event.ok ? "replay-status ok" : "replay-status fail"}>
                          {event.ok ? "成功" : "失败"}
                        </span>
                      </div>
                      {targetText(event) ? (
                        <div class="replay-target">目标：{escapeHtml(targetText(event))}</div>
                      ) : null}
                      {rows.length === 0 ? (
                        <p class="diff-empty">无字段变化</p>
                      ) : (
                        <div class="diff">
                          <div class="diff-head">
                            <span>字段</span>
                            <span>之前</span>
                            <span>之后</span>
                          </div>
                          {rows.map((row) => (
                            <div class="diff-row">
                              <span class="diff-key">{escapeHtml(row.key)}</span>
                              <span class="diff-before">{escapeHtml(primitiveText(row.before))}</span>
                              <span class="diff-after">{escapeHtml(primitiveText(row.after))}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div class="replay-meta">
                        耗时 {event.durationMs === undefined ? "—" : formatMs(event.durationMs)}
                        {event.error ? ` · ${escapeHtml(event.error)}` : ""}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          <h3 style="margin-top: var(--sa-space-lg);">会话统计</h3>
          <SessionSummary stat={sessionStat} />
        </section>
      )}

      <h2 style="margin-top: var(--sa-space-xl);">时间线</h2>
      <form method="get" action="/activity" class="journal-toolbar">
        {session ? <input type="hidden" name="session" value={session} /> : null}
        <label>
          <span>类型</span>
          <div class="field">
            <select name="type">
              <option value="">全部</option>
              {(["mutation", "ui", "validate", "export"] as JournalEventType[]).map((t) => (
                <option value={t} selected={type === t}>{typeLabel(t)}</option>
              ))}
            </select>
          </div>
        </label>
        <label>
          <span>动作</span>
          <div class="field">
            <input type="text" name="action" value={action ?? ""} placeholder="如 person.add" />
          </div>
        </label>
        <label>
          <span>日期</span>
          <div class="field">
            <input type="date" name="date" value={date ?? ""} />
          </div>
        </label>
        <button type="submit" class="btn btn-sm btn-primary">
          <i class="fa-solid fa-filter"></i> 筛选
        </button>
        <a href={filterHref({ session })} class="btn btn-sm btn-ghost">清除</a>
        <span class="journal-meta">显示 {timeline.length} / {filtered.length} 条</span>
      </form>

      {timeline.length === 0 ? (
        <p class="section-desc">没有匹配的事件，换个筛选条件试试。</p>
      ) : (
        <ol class="journal-timeline">
          {timeline.map((event) => {
            const target = targetText(event);
            return (
              <li class="journal-item">
                <span class={typeBadge(event.type)}>{typeLabel(event.type)}</span>
                <div class="journal-main">
                  <div class="journal-action">
                    <strong>{actionLabel(event.action)}</strong>
                    <code>{escapeHtml(event.action)}</code>
                    {target ? <span class="journal-target">{escapeHtml(target)}</span> : null}
                  </div>
                  <div class="journal-meta">
                    {formatTime(event.ts)} · {escapeHtml(event.session.slice(0, 8))}
                    {event.durationMs !== undefined ? ` · ${formatMs(event.durationMs)}` : ""}
                  </div>
                  {!event.ok && event.error ? (
                    <div class="journal-error">{escapeHtml(event.error)}</div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {html`
<script>
(function () {
  var steps = Array.prototype.slice.call(document.querySelectorAll('.replay-step'));
  if (steps.length === 0) return;
  var cursor = 0;
  var timer = null;

  function render() {
    steps.forEach(function (step, index) {
      step.classList.toggle('active', index === cursor);
    });
    var label = document.getElementById('replay-cursor');
    if (label) label.textContent = (cursor + 1) + ' / ' + steps.length;
    var prev = document.getElementById('replay-prev');
    var next = document.getElementById('replay-next');
    if (prev) prev.disabled = cursor === 0;
    if (next) next.disabled = cursor === steps.length - 1;
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    var play = document.getElementById('replay-play');
    if (play) play.innerHTML = '<i class="fa-solid fa-play"></i> 自动播放';
  }

  window.replayPrev = function () {
    stop();
    cursor = Math.max(0, cursor - 1);
    render();
  };

  window.replayNext = function () {
    stop();
    cursor = Math.min(steps.length - 1, cursor + 1);
    render();
  };

  window.replayToggle = function () {
    if (timer) {
      stop();
      return;
    }
    if (cursor >= steps.length - 1) cursor = 0;
    var play = document.getElementById('replay-play');
    if (play) play.innerHTML = '<i class="fa-solid fa-pause"></i> 暂停';
    render();
    timer = setInterval(function () {
      if (cursor >= steps.length - 1) {
        stop();
        return;
      }
      cursor += 1;
      render();
    }, 1500);
  };

  render();
})();
</script>
      `}
    </Layout>
  );
}

/** 保留当前筛选条件的链接（回放页退出时回到同一批事件）。 */
function filterHref(params: { session?: string; type?: string; action?: string; date?: string }): string {
  const query = new URLSearchParams();
  if (params.session) query.set("session", params.session);
  if (params.type) query.set("type", params.type);
  if (params.action) query.set("action", params.action);
  if (params.date) query.set("date", params.date);
  const text = query.toString();
  return text ? `/activity?${text}` : "/activity";
}
