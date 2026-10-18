/** @jsxImportSource hono/jsx */
/**
 * Family Tree Page — interactive D3.js tree visualization (prototype-aligned).
 *
 * Client-side: fetches /api/persons, /api/relationships and /api/project,
 * builds a hierarchy, and renders cards with zoom/pan, search, a legend and
 * a click-to-open detail panel (D3 loaded from CDN).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";

export default function FamilyTreePage() {
  if (!getProjectPath()) {
    return (
      <Layout title="世系图" currentPage="family-tree">
        <div class="empty-state"><i class="fa-solid fa-sitemap"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  // Counts are best-effort: on a failing project we still render the tree
  // container and let the client-side /api/persons surface the load error.
  const { project } = loadProject();
  const personCount = project ? project.getPersonCount() : 0;
  const generationCount = project ? project.getGenerationCount() : 0;

  return (
    <Layout title="世系图" currentPage="family-tree">
      <div class="page-header">
        <h1>世系图</h1>
        <span style="color: var(--sa-text-muted); font-size: var(--sa-text-sm);">{personCount} 位族人 · {generationCount} 个世代</span>
      </div>

      <div class="tree-card">
        <div class="tree-toolbar">
          <div class="btn-group">
            <button class="btn btn-sm" id="zoom-in" title="放大"><i class="fa-solid fa-plus"></i> 放大</button>
            <button class="btn btn-sm" id="zoom-out" title="缩小"><i class="fa-solid fa-minus"></i> 缩小</button>
            <button class="btn btn-sm" id="zoom-fit" title="适合窗口"><i class="fa-solid fa-expand"></i> 适合</button>
          </div>
          <div class="btn-group">
            <button class="btn btn-sm" id="export-btn" title="导出"><i class="fa-solid fa-download"></i> 导出</button>
          </div>
          <div class="tree-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="search-input" placeholder="搜索姓名…" />
          </div>
          <div class="legend">
            <div class="legend-item"><span class="legend-dot male"></span> 男</div>
            <div class="legend-item"><span class="legend-dot female"></span> 女</div>
            <span class="legend-sep"></span>
            <div class="legend-item"><span class="legend-dot root"></span> 始祖</div>
            <div class="legend-item"><span class="legend-dot adopted"></span> 嗣子</div>
          </div>
        </div>

        <div class="tree-container" id="tree-container">
          <div class="loading-state" id="tree-loading" style="position: absolute; inset: 0; display: flex;">
            <div class="spinner"></div>
            <p>加载世系数据…</p>
          </div>
          <div id="detail-panel" class="detail-panel">
            <div class="panel-header">
              <h3 id="panel-name">详情</h3>
              <button class="panel-close" id="panel-close"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="panel-body">
              <div class="detail-grid" id="detail-grid"></div>
              <div id="relations-container"></div>
            </div>
          </div>
        </div>
      </div>

      {html`
<script src="https://d3js.org/d3.v7.min.js"></script>
<script>
function escapeHtml(str) {
  if (str == null) return '';
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(String(str)));
  return div.innerHTML;
}

function genOf(p) {
  var m = /^gen(\\d{2})_/.exec(p.id || '');
  return m ? parseInt(m[1], 10) : null;
}

var cardW = 140, cardH = 64;

async function loadFamilyTree() {
  var container = document.getElementById('tree-container');
  var loading = document.getElementById('tree-loading');

  try {
    var responses = await Promise.all([
      fetch('/api/persons'),
      fetch('/api/relationships'),
      fetch('/api/project')
    ]);
    var persons = await responses[0].json();
    var relationships = await responses[1].json();
    var projectMeta = await responses[2].json();

    loading.style.display = 'none';

    if (!persons || !persons.length) {
      container.insertAdjacentHTML('beforeend',
        '<div class="empty-state" style="padding: var(--sa-space-2xl);"><i class="fa-solid fa-users"></i><p>暂无族人数据</p></div>');
      return;
    }

    // ── Build hierarchy from flat persons + relationships ──
    var personMap = {};
    persons.forEach(function (p) { personMap[p.id] = p; });

    var childrenMap = {}, spouseMap = {}, hasParent = {};
    relationships.forEach(function (r) {
      if (r.type === 'parent_child' && r.parent && r.child) {
        (childrenMap[r.parent] = childrenMap[r.parent] || []).push(r.child);
        hasParent[r.child] = true;
      }
      if (r.type === 'spouse' && r.person1 && r.person2) {
        (spouseMap[r.person1] = spouseMap[r.person1] || []).push(r.person2);
        (spouseMap[r.person2] = spouseMap[r.person2] || []).push(r.person1);
      }
    });

    // Roots: persons not listed as anyone's child. Sort by generation asc,
    // males first, so the primary ancestor lands at the top.
    var roots = persons.filter(function (p) { return !hasParent[p.id]; });
    roots.sort(function (a, b) {
      var ga = genOf(a), gb = genOf(b);
      if (ga !== gb) return (ga == null ? 999 : ga) - (gb == null ? 999 : gb);
      return (a.gender === 'male' ? 0 : 1) - (b.gender === 'male' ? 0 : 1);
    });
    function buildNode(personId) {
      var p = personMap[personId];
      if (!p) return null;
      var children = (childrenMap[personId] || []).map(buildNode).filter(Boolean);
      var spouses = (spouseMap[personId] || []).filter(function (sId) {
        var sp = personMap[sId];
        return sp && sp.gender !== p.gender;
      }).map(function (sId) {
        var sp = personMap[sId];
        if (!sp) return null;
        return { id: sp.id, name: sp.name, gender: sp.gender, birth_year: sp.birth_year,
                 death_year: sp.death_year, birth_order_text: sp.birth_order_text,
                 courtesy_name: sp.courtesy_name, isSpouse: true };
      }).filter(Boolean);
      return { id: p.id, name: p.name, gender: p.gender, birth_year: p.birth_year,
               death_year: p.death_year, birth_order: p.birth_order,
               birth_order_text: p.birth_order_text, courtesy_name: p.courtesy_name,
               generation: genOf(p), children: children, spouses: spouses };
    }

    // Single primary root (earliest male ancestor), mirroring the prototype:
    // only its parent_child subtree and spouses are drawn. Built via recursive
    // childrenMap descent (not d3.stratify), so a multi-root project cannot
    // throw — it simply renders the primary line.
    var primaryRoot = roots[0];
    if (!primaryRoot) {
      container.insertAdjacentHTML('beforeend',
        '<div class="error-banner" style="margin: var(--sa-space-md);"><i class="fa-solid fa-circle-exclamation"></i> 无法构建族谱层次结构。</div>');
      return;
    }
    var hierarchyData = buildNode(primaryRoot.id);
    if (!hierarchyData) {
      container.insertAdjacentHTML('beforeend',
        '<div class="error-banner" style="margin: var(--sa-space-md);"><i class="fa-solid fa-circle-exclamation"></i> 无法构建族谱层次结构。</div>');
      return;
    }

    // ── D3 layout ──
    var rect = container.getBoundingClientRect();
    var width = rect.width || 960;
    var height = rect.height || 600;

    function toD3Hierarchy(node) {
      var d3Node = { data: node, children: [] };
      if (node.children && node.children.length) {
        d3Node.children = node.children.map(toD3Hierarchy);
      }
      return d3Node;
    }

    var rootD3 = d3.hierarchy(toD3Hierarchy(hierarchyData));

    var treeLayout = d3.tree()
      .nodeSize([200, 140])
      .separation(function (a, b) { return (a.parent === b.parent ? 1.2 : 1.5); });
    treeLayout(rootD3);

    var svg = d3.select(container).select('svg');
    if (svg.empty()) {
      svg = d3.select(container).append('svg')
        .attr('width', width).attr('height', height);
    }
    var g = svg.select('g.tree-group');
    if (g.empty()) {
      g = svg.append('g').attr('class', 'tree-group');
    }

    var zoom = d3.zoom()
      .scaleExtent([0.3, 3])
      .on('zoom', function (event) { g.attr('transform', event.transform); });
    svg.call(zoom);

    // Fit tree bounds to viewport (skip virtual root)
    var realNodes = rootD3.descendants();
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    realNodes.forEach(function (n) {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    });
    if (realNodes.length) {
      var treeW = maxX - minX + cardW, treeH = maxY - minY + cardH;
      var initialScale = Math.min(width / (treeW + 80), height / (treeH + 80), 1);
      var initialX = (width - treeW * initialScale) / 2 - minX * initialScale;
      var initialY = (height - treeH * initialScale) / 2 - minY * initialScale;
      svg.call(zoom.transform, d3.zoomIdentity.translate(initialX, initialY).scale(initialScale));
    }

    // ── Links ──
    var linkPath = d3.linkVertical()
      .x(function (d) { return d.x; })
      .y(function (d) { return d.y; });

    var allLinks = rootD3.links();
    var links = g.selectAll('path.tree-link').data(allLinks, function (d) {
      return d.source.data.data.id + '-' + d.target.data.data.id;
    });
    links.exit().remove();
    links.enter().append('path')
      .attr('class', 'tree-link')
      .attr('d', function (d) { return linkPath({ source: d.source, target: d.target }); });

    // ── Node cards ──
    var nodes = g.selectAll('g.node-group').data(realNodes, function (d) { return d.data.data.id; });
    nodes.exit().remove();
    var nodesEnter = nodes.enter().append('g')
      .attr('class', 'node-group')
      .attr('transform', function (d) { return 'translate(' + d.x + ',' + d.y + ')'; });

    nodesEnter.merge(nodes).each(function (d) {
      var sel = d3.select(this);
      sel.selectAll('.node-card').remove();
      sel.selectAll('.spouse-link-line').remove();

      var p = d.data.data;
      var isMale = p.gender === 'male';
      var isRoot = p.id === primaryRoot.id;
      var isAdopted = p.courtesy_name === '继先';
      var lifeStr = p.birth_year ? (p.birth_year + ' - ' + (p.death_year || '')) : '';
      var genderSymbol = isMale ? '\u2642' : '\u2640';

      var cardClass = 'card-rect';
      if (isMale) cardClass += ' male'; else cardClass += ' female';
      if (isRoot) cardClass += ' root';
      if (isAdopted) cardClass += ' adopted';

      var cardGroup = sel.append('g').attr('class', 'node-card');
      cardGroup.append('rect')
        .attr('class', cardClass)
        .attr('x', -cardW / 2).attr('y', -cardH / 2)
        .attr('width', cardW).attr('height', cardH);

      var nameText = p.name || '';
      if (nameText.length > 6) nameText = nameText.slice(0, 5) + '\u2026';
      cardGroup.append('text').attr('class', 'name-text').attr('text-anchor', 'middle')
        .attr('x', 0).attr('y', -12).text(nameText);

      cardGroup.append('text').attr('class', 'gender-icon').attr('text-anchor', 'middle')
        .attr('x', 0).attr('y', 6).attr('fill', isMale ? '#7a8fa8' : '#c47a82').text(genderSymbol);

      if (lifeStr) {
        cardGroup.append('text').attr('class', 'life-text').attr('text-anchor', 'middle')
          .attr('x', 0).attr('y', 22).text(lifeStr);
      }

      if (p.birth_order_text) {
        var orderTag = cardGroup.append('g').attr('class', 'order-tag');
        var tagW = p.birth_order_text.length * 9 + 12;
        orderTag.append('rect')
          .attr('x', -cardW / 2 + 4).attr('y', -cardH / 2 + 4)
          .attr('width', tagW).attr('height', 16).attr('rx', 3).attr('ry', 3);
        orderTag.append('text')
          .attr('x', -cardW / 2 + 4 + 6).attr('y', -cardH / 2 + 4 + 12)
          .attr('fill', '#6b5e55').attr('font-size', '9px').attr('font-family', 'inherit')
          .text(p.birth_order_text);
      }

      cardGroup.on('click', function (event) {
        event.stopPropagation();
        openDetailPanel(p.id, persons, relationships);
      });

      // ── Spouse cards ──
      if (p.spouses && p.spouses.length) {
        p.spouses.forEach(function (sp, i) {
          var side = (i === 0 ? 1 : -1) * (cardW + 16) * 0.9;
          var spIsMale = sp.gender === 'male';
          var spLifeStr = sp.birth_year ? (sp.birth_year + ' - ' + (sp.death_year || '')) : '';
          var spCardClass = 'card-rect' + (spIsMale ? ' male' : ' female');

          var spouseG = sel.append('g').attr('class', 'node-card spouse-card')
            .attr('transform', 'translate(' + side + ', 0)');
          spouseG.append('rect')
            .attr('class', spCardClass)
            .attr('x', -cardW / 2).attr('y', -cardH / 2)
            .attr('width', cardW).attr('height', cardH);

          var spName = sp.name || '';
          if (spName.length > 6) spName = spName.slice(0, 5) + '\u2026';
          spouseG.append('text').attr('class', 'name-text').attr('text-anchor', 'middle')
            .attr('x', 0).attr('y', -12).text(spName);
          spouseG.append('text').attr('class', 'gender-icon').attr('text-anchor', 'middle')
            .attr('x', 0).attr('y', 6).attr('fill', spIsMale ? '#7a8fa8' : '#c47a82')
            .text(spIsMale ? '\u2642' : '\u2640');
          if (spLifeStr) {
            spouseG.append('text').attr('class', 'life-text').attr('text-anchor', 'middle')
              .attr('x', 0).attr('y', 22).text(spLifeStr);
          }
          spouseG.on('click', function (event) {
            event.stopPropagation();
            openDetailPanel(sp.id, persons, relationships);
          });

          sel.insert('line', ':first-child').attr('class', 'spouse-link-line')
            .attr('x1', 0).attr('y1', 0).attr('x2', side).attr('y2', 0)
            .attr('stroke', '#b8a99c').attr('stroke-width', 1).attr('stroke-dasharray', '3 2');
        });
      }
    });

    // ── Search ──
    var searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var query = this.value.trim().toLowerCase();
        svg.selectAll('.node-group').each(function (d) {
          if (!d) return;
          var name = (d.data.data.name || '').toLowerCase();
          d3.select(this).classed('hidden', !!(query && name.indexOf(query) === -1));
        });
      });
    }

    // ── Zoom controls ──
    var zoomInBtn = document.getElementById('zoom-in');
    var zoomOutBtn = document.getElementById('zoom-out');
    var zoomFitBtn = document.getElementById('zoom-fit');
    var exportBtn = document.getElementById('export-btn');

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () { svg.transition().duration(200).call(zoom.scaleBy, 1.3); });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () { svg.transition().duration(200).call(zoom.scaleBy, 0.7); });
    }
    if (zoomFitBtn) {
      zoomFitBtn.addEventListener('click', function () {
        var bounds = g.node().getBBox();
        if (!bounds.width || !bounds.height) return;
        var scale = Math.min(width / (bounds.width + 80), height / (bounds.height + 80), 1.2);
        var tx = (width - bounds.width * scale) / 2 - bounds.x * scale;
        var ty = (height - bounds.height * scale) / 2 - bounds.y * scale;
        svg.transition().duration(400).call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
      });
    }
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        var serializer = new XMLSerializer();
        var src = svg.node().cloneNode(true);
        src.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        src.setAttribute('width', width);
        src.setAttribute('height', height);
        var blob = new Blob([serializer.serializeToString(src)], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'family-tree.svg';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      });
    }

    // ── Resize ──
    function handleResize() {
      var r = container.getBoundingClientRect();
      if (r.width !== width || r.height !== height) {
        width = r.width;
        height = r.height;
        svg.attr('width', width).attr('height', height);
      }
    }
    window.addEventListener('resize', handleResize);

    // ── Close panel on background click / close button ──
    svg.on('click', function () {
      var panel = document.getElementById('detail-panel');
      if (panel) panel.classList.remove('open');
    });
    var panelClose = document.getElementById('panel-close');
    if (panelClose) {
      panelClose.addEventListener('click', function () {
        var panel = document.getElementById('detail-panel');
        if (panel) panel.classList.remove('open');
      });
    }

  } catch (err) {
    loading.style.display = 'none';
    document.getElementById('tree-container').insertAdjacentHTML('beforeend',
      '<div class="error-banner" style="margin: var(--sa-space-md);"><i class="fa-solid fa-circle-exclamation"></i> 加载失败: ' + escapeHtml(err.message) + '</div>');
  }
}

/* ─── Detail Panel ─── */
function openDetailPanel(personId, persons, relationships) {
  var personMap = {};
  persons.forEach(function (p) { personMap[p.id] = p; });

  var p = personMap[personId];
  if (!p) return;

  document.getElementById('panel-name').textContent = p.name || '详情';
  var grid = document.getElementById('detail-grid');
  if (!grid) return;

  var html = '';
  html += '<div class="label">姓名</div><div class="value">' + escapeHtml(p.name) + '</div>';
  if (p.courtesy_name) {
    html += '<div class="label">字</div><div class="value">' + escapeHtml(p.courtesy_name) + '</div>';
  }
  html += '<div class="label">性别</div><div class="value">' + (p.gender === 'male' ? '男' : '女') + '</div>';
  if (p.birth_year || p.death_year) {
    var life = '';
    if (p.birth_year) life += p.birth_year;
    life += ' - ';
    if (p.death_year) life += p.death_year;
    if (!p.death_year && p.birth_year) life += '\u2014';
    html += '<div class="label">生卒</div><div class="value">' + escapeHtml(life) + '</div>';
  }
  html += '<div class="label">ID</div><div class="value"><span class="id-tag">' + escapeHtml(p.id) + '</span></div>';
  if (p.birth_order_text) {
    html += '<div class="label">排行</div><div class="value"><span class="tag">' + escapeHtml(p.birth_order_text) + '</span></div>';
  }
  var pgen = genOf(p);
  if (pgen != null) {
    html += '<div class="label">世次</div><div class="value">第' + pgen + '世</div>';
  }
  grid.innerHTML = html;

  // ── Relations ──
  var relContainer = document.getElementById('relations-container');
  if (!relContainer) return;
  relContainer.innerHTML = '';

  var parents = [], children = [], spouses = [], siblings = [];
  relationships.forEach(function (r) {
    if (r.type === 'parent_child') {
      if (r.child === personId) {
        var parent = personMap[r.parent];
        if (parent) parents.push({ id: parent.id, name: parent.name });
      }
      if (r.parent === personId) {
        var child = personMap[r.child];
        if (child) children.push({ id: child.id, name: child.name });
      }
    }
    if (r.type === 'spouse') {
      if (r.person1 === personId || r.person2 === personId) {
        var spouseId = r.person1 === personId ? r.person2 : r.person1;
        var spouse = personMap[spouseId];
        if (spouse) spouses.push({ id: spouse.id, name: spouse.name });
      }
    }
  });

  // Siblings: same parent, different child
  var myParentIds = parents.map(function (x) { return x.id; });
  myParentIds.forEach(function (parentId) {
    relationships.forEach(function (r) {
      if (r.type === 'parent_child' && r.parent === parentId && r.child !== personId) {
        var sibling = personMap[r.child];
        if (sibling) siblings.push({ id: sibling.id, name: sibling.name });
      }
    });
  });

  function buildRelSection(title, items) {
    if (!items.length) return '';
    var h = '<div class="relation-section"><h4>' + title + '</h4><ul class="relation-list">';
    items.forEach(function (item) { h += '<li>' + escapeHtml(item.name) + '</li>'; });
    h += '</ul></div>';
    return h;
  }

  var relHtml = '';
  if (parents.length) relHtml += buildRelSection('父母', parents);
  if (spouses.length) relHtml += buildRelSection('配偶', spouses);
  if (children.length) relHtml += buildRelSection('子女', children);
  if (siblings.length) {
    var seen = {};
    var uniqueSiblings = siblings.filter(function (s) {
      var key = s.id;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
    relHtml += buildRelSection('兄弟姐妹', uniqueSiblings);
  }
  if (!parents.length && !children.length && !spouses.length && !siblings.length) {
    relHtml += '<div class="relation-section"><h4>亲属关系</h4><p class="no-rel">暂无已登记的关系</p></div>';
  }
  relContainer.innerHTML = relHtml;

  var panel = document.getElementById('detail-panel');
  if (panel) panel.classList.add('open');
}

loadFamilyTree();
</script>
      `}
    </Layout>
  );
}
