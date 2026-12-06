/** @jsxImportSource hono/jsx */
/**
 * Persons Page — searchable, filterable person list with pagination.
 *
 * Server-side: ?gen=N filters rows by generation; renders gen badges,
 * gender text, and row actions (详情/编辑/移除).
 * Client-side: search (name + courtesy name), numbered pagination, and a
 * self-contained delete-consequence dialog.
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { IssueBanner } from "../components/IssueBanner";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";
import { escapeHtml } from "../lib/util";

export default function PersonsPage({ gen }: { gen?: string }) {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="族人" currentPage="persons">
        <div class="empty-state"><i class="fa-solid fa-users"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }
  const { project, error, issues } = loadProject();
  if (!project) {
    return (
      <Layout title="族人" currentPage="persons">
        <div class="error-banner" style="margin: var(--sa-space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目文件无法加载族人列表。
          {error ? <div style="font-size: var(--sa-text-sm); margin-top: var(--sa-space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }

  const allPersons = project.getAllPersons();
  const generations = project.getGenerations();

  // ?gen=N 世代过滤（服务端，支持 dashboard 世代链深链）
  const genParam = gen !== undefined && /^\d+$/.test(gen) ? Number.parseInt(gen, 10) : NaN;
  // 世代来自数据（personsOf 写入），不从 id 前缀解析：单文件模型的 id 是不透明句柄。
  const persons = Number.isNaN(genParam)
    ? allPersons
    : allPersons.filter((p) => p.generation === genParam);

  const commandBar = (
    <>
      <div class="command-left">
        <span class="command-crumb">样例 / 族人</span>
        <h1>族人</h1>
        <span class="command-count">
          收录 <span class="num-em" id="personCount">{persons.length}</span> 人 · 凡 <span class="num-em">{generations.length}</span> 世
        </span>
      </div>
      <div class="command-actions">
        <div class="search-bar">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="search-input" placeholder="按姓名、字号检索…" />
        </div>
        <a href="/new" class="btn btn-primary"><i class="fa-solid fa-plus"></i> 新增族人</a>
      </div>
    </>
  );

  return (
    <Layout title="族人" currentPage="persons" commandBar={commandBar}>
      <IssueBanner issues={issues} />

      <div class="list-toolbar">
        <div class="gen-filter">
          <span class="f-label">世代：</span>
          <a href="/persons" class={`gen-block${Number.isNaN(genParam) ? " active" : ""}`}>全部</a>
          {generations.map((g) => (
            <a
              href={`/persons?gen=${g.number}`}
              class={`gen-block${genParam === g.number ? " active" : ""}`}
            >
              {g.number} 世
            </a>
          ))}
        </div>
        <div class="density-toggle btn-group" role="group" aria-label="表格密度">
          <button type="button" class="btn btn-sm active" data-density="comfort">舒适</button>
          <button type="button" class="btn btn-sm" data-density="dense">紧凑</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table" id="persons-table">
          <thead>
            <tr>
              <th>姓名</th>
              <th>世代</th>
              <th>性别</th>
              <th>生卒年</th>
              <th class="col-actions"></th>
            </tr>
          </thead>
          <tbody id="persons-tbody">
            {persons.map((p) => {
              const searchText = (p.name + " " + (p.courtesy_name || "")).toLowerCase();
              const genNum = p.generation;
              const genderCell =
                p.gender === "male" ? (
                  <span class="gender-m"><i class="fa-solid fa-mars"></i> 男</span>
                ) : p.gender === "female" ? (
                  <span class="gender-f"><i class="fa-solid fa-venus"></i> 女</span>
                ) : (
                  "—"
                );
              return (
                <tr data-search={searchText}>
                  <td class="name-cell">
                    <a href={`/person/${escapeHtml(p.id)}`} style="font-weight: 500; color: var(--sa-primary); text-decoration: none;">{escapeHtml(p.name)}</a>
                    {p.courtesy_name ? <span class="zi"> 字{escapeHtml(p.courtesy_name)}</span> : null}
                  </td>
                  <td>{genNum == null ? "—" : <span class="gen-badge">{genNum} 世</span>}</td>
                  <td>{genderCell}</td>
                  <td class="lifespan">
                    <span class="year">{p.birth_year ?? "—"}</span>
                    <span class="sep">—</span>
                    <span class="year">{p.death_year ?? "—"}</span>
                  </td>
                  <td class="col-actions row-actions">
                    <a href={`/person/${escapeHtml(p.id)}`} class="row-btn"><i class="fa-solid fa-eye"></i> 详情</a>
                    <a href={`/editor?id=${encodeURIComponent(p.id)}`} class="row-btn"><i class="fa-solid fa-pen-to-square"></i> 编辑</a>
                    <a href="#" class="row-btn row-btn-danger" onclick={`return promptDeletePerson('${escapeHtml(p.id)}')`}><i class="fa-solid fa-trash-can"></i> 移除</a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div class="pagination" id="pagination">
        <button class="btn btn-sm" id="prev-page" onclick="changePage(-1)" disabled>
          <i class="fa-solid fa-chevron-left"></i> 上一页
        </button>
        <span class="page-info" id="page-info">第 1 / 1 页</span>
        <span id="page-numbers"></span>
        <button class="btn btn-sm" id="next-page" onclick="changePage(1)" disabled>
          下一页 <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>

      {html`
<script>
  const PAGE_SIZE = 20;
  let currentPage = 0;
  let allRows = Array.from(document.querySelectorAll('#persons-tbody tr'));

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getFilteredRows() {
    const query = document.getElementById('search-input').value.toLowerCase().trim();
    return allRows.filter(function(row) {
      return !query || (row.getAttribute('data-search') || '').includes(query);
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
      tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--sa-text-muted); padding: var(--sa-space-xl);">未找到匹配的族人，尝试修改搜索条件或选择其他世代</td></tr>';
    } else {
      pageRows.forEach(function(row) { tbody.appendChild(row.cloneNode(true)); });
    }

    document.getElementById('personCount').textContent = String(filtered.length);
    document.getElementById('page-info').textContent = '第 ' + (currentPage + 1) + ' / ' + totalPages + ' 页';
    document.getElementById('prev-page').disabled = currentPage <= 0;
    document.getElementById('next-page').disabled = currentPage >= totalPages - 1;

    const windowed = [];
    if (totalPages <= 7) {
      for (let j = 1; j <= totalPages; j++) windowed.push(j);
    } else {
      windowed.push(1);
      const start = Math.max(2, currentPage + 1 - 1);
      const end = Math.min(totalPages - 1, currentPage + 1 + 1);
      if (start > 2) windowed.push('…');
      for (let j = start; j <= end; j++) windowed.push(j);
      if (end < totalPages - 1) windowed.push('…');
      windowed.push(totalPages);
    }
    let numHtml = '';
    windowed.forEach(function (p) {
      if (p === '…') {
        numHtml += '<span class="page-ellipsis">…</span>';
      } else {
        numHtml += '<a href="#" class="page-btn' + (p === currentPage + 1 ? ' active' : '') +
          '" onclick="currentPage=' + (p - 1) + ';renderPage();return false;">' + p + '</a>';
      }
    });
    document.getElementById('page-numbers').innerHTML = numHtml;
  }

  function changePage(delta) {
    currentPage += delta;
    renderPage();
  }

  const densityButtons = document.querySelectorAll('.density-toggle button');
  let density = 'comfort';
  try { density = localStorage.getItem('persons-density') || 'comfort'; } catch (_e) {}
  function applyDensity(next) {
    density = next;
    document.getElementById('persons-table').classList.toggle('table-dense', next === 'dense');
    densityButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-density') === next);
    });
    try { localStorage.setItem('persons-density', next); } catch (_e) {}
  }
  densityButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyDensity(btn.getAttribute('data-density'));
    });
  });
  applyDensity(density);

  let searchTimer = null;
  document.getElementById('search-input').addEventListener('input', function() {
    currentPage = 0;
    renderPage();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function() {
      if (!window.GenTelemetry) return;
      // 只报命中的条数，不报搜索词。
      window.GenTelemetry.track('search', {
        route: '/persons',
        payload: { resultCount: getFilteredRows().length },
      });
    }, 500);
  });

  document.querySelectorAll('.gen-filter .gen-block').forEach(function(link) {
    link.addEventListener('click', function() {
      var href = link.getAttribute('href') || '';
      var matched = href.match(/[?&]gen=(\d+)/);
      if (!window.GenTelemetry) return;
      window.GenTelemetry.track('filter', {
        route: '/persons',
        payload: matched ? { generation: Number(matched[1]) } : undefined,
      });
      window.GenTelemetry.flush();
    });
  });

  // ── 删除后果对话框（页面自包含） ──
  let DELETE_PERSON_ID = null;
  let deletePhotosToRemove = [];

  function closeDeleteDialog() {
    const overlay = document.getElementById('delete-dialog');
    if (overlay) overlay.remove();
  }

  function promptDeletePerson(id) {
    DELETE_PERSON_ID = id;
    closeDeleteDialog();
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';
    overlay.id = 'delete-dialog';
    overlay.innerHTML =
      '<div class="dialog-box wide">' +
        '<h3>确认移除</h3>' +
        '<div id="delete-dialog-body">' +
          '<div class="loading-state"><div class="spinner"></div><p>正在计算删除影响…</p></div>' +
        '</div>' +
        '<div class="dialog-actions" id="delete-dialog-actions" style="display: none;">' +
          '<button class="btn btn-ghost" onclick="closeDeleteDialog()">取消</button>' +
          '<button class="btn btn-danger" id="delete-confirm-btn" onclick="executeDelete()">确认移除</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    fetch('/api/persons/' + encodeURIComponent(id) + '/delete-info').then(function(res) {
      return res.json();
    }).then(function(data) {
      if (data.error) throw new Error(data.error);
      renderDeleteInfo(data);
    }).catch(function(err) {
      document.getElementById('delete-dialog-body').innerHTML =
        '<div class="error-banner"><i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message) + '</div>';
      document.getElementById('delete-dialog-actions').style.display = 'flex';
      document.getElementById('delete-confirm-btn').disabled = true;
    });
    return false;
  }

  function renderDeleteInfo(data) {
    deletePhotosToRemove = [];
    const body = document.getElementById('delete-dialog-body');
    let htmlStr = '<div style="max-height: 46vh; overflow-y: auto;">';

    htmlStr += '<p style="font-weight: 600; margin: 0 0 var(--sa-space-2xs);">关系影响</p>';
    if (data.relations.length === 0) {
      htmlStr += '<p style="color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin: 0;">未登记任何关系</p>';
    } else {
      const shown = data.relations.slice(0, 5);
      htmlStr += '<ul style="margin: 0; padding-left: var(--sa-space-md); font-size: var(--sa-text-sm);">';
      shown.forEach(function(r) {
        htmlStr += '<li>' + esc(r.label) + ' — ' + esc(r.counterpartName) + ' (' + esc(r.counterpartId) + ')</li>';
      });
      if (data.relations.length > 5) {
        htmlStr += '<li style="color: var(--sa-text-muted);">…共 ' + data.relations.length + ' 条关系</li>';
      }
      htmlStr += '</ul>';
    }

    htmlStr += '<p style="font-weight: 600; margin: var(--sa-space-sm) 0 var(--sa-space-2xs);">后代影响</p>';
    if (data.descendantCount === 0) {
      htmlStr += '<p style="color: var(--sa-success); font-size: var(--sa-text-sm); margin: 0;">无后代，仅影响本人</p>';
    } else {
      htmlStr += '<p style="color: var(--sa-danger); font-size: var(--sa-text-sm); margin: 0;">' + data.descendantCount + ' 名后代将失去祖先关联</p>';
    }

    htmlStr += '<p style="font-weight: 600; margin: var(--sa-space-sm) 0 var(--sa-space-2xs);">孤儿记录</p>';
    if (data.orphanNames.length === 0) {
      htmlStr += '<p style="color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin: 0;">不影响其他族人的关系连接</p>';
    } else {
      const shownOrphans = data.orphanNames.slice(0, 5);
      htmlStr += '<p style="font-size: var(--sa-text-sm); margin: 0;">' + shownOrphans.map(esc).join('、') +
        (data.orphanNames.length > 5 ? ' 等 ' + data.orphanNames.length + ' 人' : '') +
        ' 将变成孤儿记录</p>';
    }

    htmlStr += '<p style="color: var(--sa-danger); font-size: var(--sa-text-sm); margin: var(--sa-space-sm) 0 0;">删除后重新添加将丢失生平、照片及全部关系记录</p>';

    const zeroRef = data.photos.filter(function(ph) { return ph.refCountAfterDelete <= 0; });
    if (zeroRef.length > 0) {
      deletePhotosToRemove = zeroRef.map(function(ph) { return ph.path; });
      htmlStr += '<p style="font-weight: 600; margin: var(--sa-space-sm) 0 var(--sa-space-2xs);">照片文件</p>';
      htmlStr += '<p style="font-size: var(--sa-text-sm); margin: 0; word-break: break-all;">' +
        zeroRef.map(function(ph) { return esc(String(ph.path).replace(/^resources\\//, '')); }).join('、') + '</p>';
      htmlStr += '<label style="display: flex; align-items: center; gap: var(--sa-space-2xs); font-size: var(--sa-text-sm); margin-top: var(--sa-space-2xs); cursor: pointer;">' +
        '<input type="checkbox" id="delete-photos-cb" checked> 同时删除这些照片文件</label>';
    }

    htmlStr += '</div>';
    body.innerHTML = htmlStr;
    document.getElementById('delete-dialog-actions').style.display = 'flex';
  }

  function executeDelete() {
    const btn = document.getElementById('delete-confirm-btn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 删除中…';
    fetch('/api/persons/' + encodeURIComponent(DELETE_PERSON_ID), {
      method: 'DELETE',
      headers: { 'X-Confirm-Delete': 'true' },
    }).then(function(res) {
      return res.json();
    }).then(function(data) {
      if (data.error) throw new Error(data.error);
      const cb = document.getElementById('delete-photos-cb');
      if (cb && cb.checked) {
        return Promise.all(deletePhotosToRemove.map(function(path) {
          const name = String(path).replace(/^resources\\//, '');
          return fetch('/api/resources/' + encodeURIComponent(name), { method: 'DELETE' }).catch(function() {});
        })).then(function() { return null; });
      }
      return null;
    }).then(function() {
      window.location.reload();
    }).catch(function(err) {
      btn.disabled = false;
      btn.innerHTML = '确认移除';
      const body = document.getElementById('delete-dialog-body');
      const errEl = document.createElement('div');
      errEl.className = 'error-banner';
      errEl.style.marginTop = 'var(--sa-space-sm)';
      errEl.innerHTML = '<i class="fa-solid fa-circle-exclamation"></i> ' + esc(err.message);
      body.appendChild(errEl);
    });
  }

  renderPage();
</script>
      `}
    </Layout>
  );
}
