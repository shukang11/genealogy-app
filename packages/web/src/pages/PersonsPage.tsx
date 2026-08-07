/** @jsxImportSource hono/jsx */
/**
 * Persons Page — searchable, filterable person list with pagination.
 *
 * Renders server-side first, then client-side JS handles filter/pagination.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";
import { escapeHtml } from "../lib/util";

export default function PersonsPage() {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="族人" currentPage="persons">
        <div class="empty-state"><i class="fa-regular fa-users"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }
  const { project, error } = loadProject();
  if (!project) {
    return (
      <Layout title="族人" currentPage="persons">
        <div class="error-banner" style="margin: var(--space-md);">
          <i class="fa-regular fa-circle-exclamation"></i>
          项目数据校验失败，无法加载族人列表。
          {error ? <div style="font-size: var(--text-sm); margin-top: var(--space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }

  const persons = project.getAllPersons();
  const generations = project.getGenerations();

  return (
    <Layout title="族人" currentPage="persons">
      <div class="page-header">
        <h1>族人</h1>
        <span style="color: var(--text-muted); font-size: var(--text-sm);" id="total-count">共 {persons.length} 人</span>
      </div>

      <div class="filter-bar">
        <div class="field" style="margin-bottom: 0; flex: 1; min-width: 160px;">
          <input type="text" id="search-input" placeholder="搜索姓名…" style="font-family: var(--font);" />
        </div>
        <select id="gen-filter" class="field" style="margin-bottom: 0; flex: 0 0 auto; min-width: 120px;">
          <option value="">所有世代</option>
          {generations.map((g) => {
            const num = g.number ?? "";
            const label = g.generationName || `第${num}世`;
            return <option value={`gen${String(num).padStart(2, "0")}`}>{escapeHtml(label)}</option>;
          })}
        </select>
      </div>

      <div class="table-wrap">
        <table class="data-table" id="persons-table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>性别</th>
              <th>生卒年</th>
              <th class="col-actions"></th>
            </tr>
          </thead>
          <tbody id="persons-tbody">
            {persons.map((p) => {
              const genId = p.id?.match(/^gen(\d{2})_/)?.[1] ?? "";
              const nameDisplay = escapeHtml(p.name) + (p.courtesy_name ? "（" + escapeHtml(p.courtesy_name) + "）" : "");
              const genIcon = p.gender === "male"
                ? '<i class="fa-regular fa-mars" style="color: #4a90d9;"></i>'
                : p.gender === "female"
                  ? '<i class="fa-regular fa-venus" style="color: #d94a7a;"></i>'
                  : "—";
              const lifeYears = [p.birth_year, p.death_year].filter((y) => y != null).join(" — ");
              return (
                <tr data-name={escapeHtml(p.name).toLowerCase()} data-gen={genId}>
                  <td><a href={`/person/${escapeHtml(p.id)}`} style="font-weight: 500; color: var(--accent); text-decoration: none;">{nameDisplay}</a></td>
                  <td>{html`${genIcon}`}</td>
                  <td>{lifeYears || "—"}</td>
                  <td class="col-actions"><a href={`/person/${escapeHtml(p.id)}`} class="btn btn-sm btn-ghost">详情</a></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div class="pagination" id="pagination">
        <button class="btn btn-sm" id="prev-page" onclick="changePage(-1)" disabled>
          <i class="fa-regular fa-chevron-left"></i> 上一页
        </button>
        <span class="page-info" id="page-info">1 / 1</span>
        <button class="btn btn-sm" id="next-page" onclick="changePage(1)" disabled>
          下一页 <i class="fa-regular fa-chevron-right"></i>
        </button>
      </div>

      {html`
<script>
  const PAGE_SIZE = 8;
  let currentPage = 0;
  let allRows = Array.from(document.querySelectorAll('#persons-tbody tr'));

  function getFilteredRows() {
    const query = document.getElementById('search-input').value.toLowerCase().trim();
    const genFilter = document.getElementById('gen-filter').value;
    return allRows.filter(function(row) {
      const nameMatch = !query || row.getAttribute('data-name').includes(query);
      const genMatch = !genFilter || row.getAttribute('data-gen') === genFilter;
      return nameMatch && genMatch;
    });
  }

  function renderPage() {
    const tbody = document.getElementById('persons-tbody');
    const filtered = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

    if (currentPage >= totalPages) currentPage = totalPages - 1;
    if (currentPage < 0) currentPage = 0;

    const start = currentPage * PAGE_SIZE;
    const pageRows = filtered.slice(start, start + PAGE_SIZE);

    tbody.innerHTML = '';
    if (pageRows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: var(--space-xl);">未找到匹配的族人</td></tr>';
    } else {
      pageRows.forEach(function(row) { tbody.appendChild(row.cloneNode(true)); });
    }

    document.getElementById('total-count').textContent = '共 ' + filtered.length + ' 人';
    document.getElementById('page-info').textContent = (totalPages > 0 ? (currentPage + 1) : 0) + ' / ' + totalPages;
    document.getElementById('prev-page').disabled = currentPage <= 0;
    document.getElementById('next-page').disabled = currentPage >= totalPages - 1;
  }

  function changePage(delta) {
    currentPage += delta;
    renderPage();
  }

  document.getElementById('search-input').addEventListener('input', function() {
    currentPage = 0;
    renderPage();
  });
  document.getElementById('gen-filter').addEventListener('change', function() {
    currentPage = 0;
    renderPage();
  });

  renderPage();
</script>
      `}
    </Layout>
  );
}
