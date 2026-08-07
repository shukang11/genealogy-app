/** @jsxImportSource hono/jsx */
/**
 * Family Tree Page — D3.js interactive tree visualization.
 *
 * Client-side: fetches /api/persons and /api/relationships,
 * then renders using D3 (loaded from CDN).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";

export default function FamilyTreePage() {
  if (!getProjectPath()) {
    return (
      <Layout title="世系图" currentPage="family-tree">
        <div class="empty-state"><i class="fa-regular fa-sitemap"></i><p>请加载项目后查看</p></div>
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
        <span style="color: var(--text-muted); font-size: var(--text-sm);">{personCount} 位族人 · {generationCount} 个世代</span>
      </div>
      <div class="card" style="padding: 0; overflow: hidden; min-height: 500px;">
        <div id="family-tree-container" style="width: 100%; min-height: 500px; position: relative;">
          <div class="loading-state" id="tree-loading" style="position: absolute; inset: 0; display: flex;">
            <div class="spinner"></div>
            <p>加载世系数据…</p>
          </div>
        </div>
      </div>
      {html`
<script src="https://d3js.org/d3.v7.min.js"></script>
<script>
async function loadFamilyTree() {
  const container = document.getElementById('family-tree-container');
  const loading = document.getElementById('tree-loading');

  try {
    const [personsRes, relsRes] = await Promise.all([
      fetch('/api/persons'),
      fetch('/api/relationships'),
    ]);
    const persons = await personsRes.json();
    const relationships = await relsRes.json();

    loading.style.display = 'none';

    if (persons.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding: var(--space-2xl);"><i class="fa-regular fa-users"></i><p>暂无族人数据</p></div>';
      return;
    }

    const width = container.clientWidth || 800;
    const height = Math.max(500, persons.length * 40);

    const svg = d3.select('#family-tree-container')
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .style('background', 'var(--surface)');

    const g = svg.append('g')
      .attr('transform', 'translate(40, 40)');

    const personMap = {};
    persons.forEach(function(p) { personMap[p.id] = p; });

    const links = [];
    const nodeSet = new Set();
    relationships.forEach(function(rel) {
      if (rel.type === 'parent_child' && rel.parent && rel.child) {
        links.push({ source: rel.child, target: rel.parent });
        nodeSet.add(rel.parent);
        nodeSet.add(rel.child);
      }
    });

    const nodes = Array.from(nodeSet).map(function(id) {
      return { id: id, name: (personMap[id] || {}).name || id };
    });

    if (links.length === 0) {
      persons.forEach(function(p, i) {
        g.append('text')
          .attr('x', 0)
          .attr('y', i * 30 + 20)
          .attr('font-family', 'var(--font)')
          .attr('font-size', '14px')
          .attr('fill', 'var(--text)')
          .text(p.name + (p.courtesy_name ? ' (' + p.courtesy_name + ')' : '') + ' — ' + (p.gender === 'male' ? '\u2642' : p.gender === 'female' ? '\u2640' : ''));
      });
      return;
    }

    const stratify = d3.stratify()
      .id(function(d) { return d.id; })
      .parentId(function(d) {
        const link = links.find(function(l) { return l.source === d.id; });
        return link ? link.target : null;
      });

    const root = stratify(nodes)
      .sort(function(a, b) { return (a.data.name || '').localeCompare(b.data.name || ''); });

    const treeLayout = d3.tree().size([width - 80, height - 80]);
    treeLayout(root);

    g.selectAll('.link')
      .data(root.links())
      .enter().append('path')
      .attr('class', 'link')
      .attr('fill', 'none')
      .attr('stroke', 'var(--border-mid)')
      .attr('stroke-width', 1.5)
      .attr('d', d3.linkHorizontal()
        .x(function(d) { return d.y; })
        .y(function(d) { return d.x; })
      );

    const node = g.selectAll('.node')
      .data(root.descendants())
      .enter().append('g')
      .attr('class', 'node')
      .attr('transform', function(d) { return 'translate(' + d.y + ',' + d.x + ')'; });

    node.append('circle')
      .attr('r', 5)
      .attr('fill', 'var(--accent)')
      .attr('stroke', 'var(--surface)')
      .attr('stroke-width', 2);

    node.append('text')
      .attr('dx', 10)
      .attr('dy', 4)
      .attr('font-family', 'var(--font)')
      .attr('font-size', '13px')
      .attr('fill', 'var(--text)')
      .text(function(d) { return d.data.name; });

    const maxY = d3.max(root.descendants(), function(d) { return d.x; }) || height;
    svg.attr('height', maxY + 80);

  } catch (err) {
    loading.style.display = 'none';
    container.innerHTML = '<div class="error-banner" style="margin: var(--space-md);"><i class="fa-regular fa-circle-exclamation"></i> 加载失败: ' + err.message + '</div>';
  }
}

loadFamilyTree();
</script>
      `}
    </Layout>
  );
}
