/**
 * family-tree.js — D3 Family Tree Rendering
 * Classical-minimalist design for Oh My Pi 族谱 app.
 *
 * Data contract (d3.hierarchy):
 *   d3Node = { data: nodeObj, children: [...] }
 *   d3.hierarchy(d3Node) → hierarchy node where
 *     d.data = { data: nodeObj, children: [...] }
 *     d.data.data = actual person object
 *
 * So inside D3 .each() / .data() / callbacks, use:
 *   d.data.data.id, d.data.data.name, d.data.data.gender, etc.
 */
(function () {
  'use strict';

  /* ─── Helpers ─── */
  function escapeHtml(str) {
    if (str == null) return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(String(str)));
    return div.innerHTML;
  }

  /* ─── State ─── */
  var fd = window.familyData;
  var mainEl = document.querySelector('.main');

  /* ─── Hierarchy Building ─── */

  /**
   * Build a nested tree from flat relationship data.
   * Returns a node object: { id, name, gender, birth_year, ..., children, spouses }.
   */
  function buildHierarchy() {
    if (!fd || !fd.allPersons || !fd.allPersons.length) return null;

    // Build lookup maps
    var personMap = {};
    fd.allPersons.forEach(function (p) { personMap[p.id] = p; });

    var childrenMap = {};
    var spouseMap = {};
    (fd.allRelationships || []).forEach(function (r) {
      if (r.type === 'parent_child') {
        if (!childrenMap[r.parent]) childrenMap[r.parent] = [];
        childrenMap[r.parent].push(r.child);
      }
      if (r.type === 'spouse') {
        if (!spouseMap[r.person1]) spouseMap[r.person1] = [];
        spouseMap[r.person1].push(r.person2);
        if (!spouseMap[r.person2]) spouseMap[r.person2] = [];
        spouseMap[r.person2].push(r.person1);
      }
    });

    // Find root — first male in generation 1
    var gen1 = (fd.generations || []).filter(function (g) { return g.number === 1; });
    if (!gen1.length) return null;
    var rootCandidates = gen1[0].persons.filter(function (p) { return p.gender === 'male'; });
    if (!rootCandidates.length) rootCandidates = gen1[0].persons;
    var rootPerson = rootCandidates[0];
    if (!rootPerson) return null;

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
        return {
          id: sp.id,
          name: sp.name,
          gender: sp.gender,
          birth_year: sp.birth_year,
          death_year: sp.death_year,
          birth_order_text: sp.birth_order_text,
          courtesy_name: sp.courtesy_name,
          isSpouse: true
        };
      }).filter(Boolean);

      return {
        id: p.id,
        name: p.name,
        gender: p.gender,
        birth_year: p.birth_year,
        death_year: p.death_year,
        birth_order: p.birth_order,
        birth_order_text: p.birth_order_text,
        courtesy_name: p.courtesy_name,
        generation: p.generation,
        children: children,
        spouses: spouses
      };
    }

    return buildNode(rootPerson.id);
  }

  /* ─── toD3Hierarchy — critical wrapper ─── */
  function toD3Hierarchy(node) {
    var d3Node = { data: node, children: [] };
    if (node.children && node.children.length) {
      d3Node.children = node.children.map(toD3Hierarchy);
    }
    return d3Node;
  }

  /* ─── D3 Rendering ─── */
  function initTree() {
    var hierarchyData = buildHierarchy();
    if (!hierarchyData) {
      mainEl.setAttribute('data-state', 'error');
      var em = document.getElementById('error-message');
      if (em) em.textContent = '无法构建族谱层次结构。';
      return;
    }

    // Update stats
    var statsSummary = document.getElementById('stats-summary');
    if (statsSummary) {
      statsSummary.innerHTML =
        '<span class="tag">' + escapeHtml(fd.project && fd.project.name ? fd.project.name : '') + '</span> ' +
        (fd.totalGenerations || '?') + ' 世 · ' +
        (fd.totalPersons || '?') + ' 人 · ' +
        (fd.totalRelationships || '?') + ' 关系';
    }

    var container = document.getElementById('tree-container');
    if (!container) return;
    var rect = container.getBoundingClientRect();
    var width = rect.width || 960;
    var height = rect.height || 600;

    // Build D3 hierarchy
    var rootD3 = d3.hierarchy(toD3Hierarchy(hierarchyData));

    // Layout. Spouses are not tree nodes; their cards extend the anchor's
    // right edge, and every spouse is counted. See tree-metrics.js.
    var metrics = window.GenealogyTreeMetrics;
    var cardW = metrics.cardW, cardH = metrics.cardH;
    var treeLayout = d3.tree()
      .nodeSize([1, metrics.depthPitch])
      .separation(metrics.separation);

    treeLayout(rootD3);

    // ── SVG ──
    var svg = d3.select(container).select('svg');
    if (svg.empty()) {
      svg = d3.select(container).append('svg')
        .attr('width', width)
        .attr('height', height);
    }

    var g = svg.select('g.tree-group');
    if (g.empty()) {
      g = svg.append('g')
        .attr('class', 'tree-group');
    }

    // Screen-fixed generation rail. Horizontal pan does not move it;
    // vertical pan and zoom use the same y transform as the tree.
    var axisReserve = 72;
    var axisPad = 16;
    var shield = svg.select('rect.gen-axis-shield');
    if (shield.empty()) shield = svg.append('rect').attr('class', 'gen-axis-shield');
    shield.attr('x', 0).attr('y', 0).attr('width', axisReserve).attr('height', height);

    var genAxis = svg.select('g.gen-axis');
    if (genAxis.empty()) genAxis = svg.append('g').attr('class', 'gen-axis');
    genAxis.selectAll('*').remove();
    metrics.generationRows(rootD3.descendants()).forEach(function (row) {
      var label = genAxis.append('g')
        .attr('class', 'gen-axis-label')
        .attr('transform', 'translate(0,' + row.y + ')');
      var text = label.append('text')
        .attr('class', 'gen-axis-text')
        .text('第' + row.generation + '世');
      var textWidth = 48;
      if (text.node() && text.node().getComputedTextLength) {
        textWidth = text.node().getComputedTextLength() || textWidth;
      }
      label.insert('rect', 'text')
        .attr('class', 'gen-axis-bg')
        .attr('x', -6)
        .attr('y', -11)
        .attr('width', textWidth + 12)
        .attr('height', 22)
        .attr('rx', 3);
    });

    function placeGenAxis(transform) {
      genAxis.attr('transform', 'translate(' + axisPad + ',' + transform.y + ') scale(' + transform.k + ')');
    }

    function frameTransform(treeX, treeY, treeWidth, treeHeight, maxScale) {
      var availW = Math.max(width - axisReserve, 1);
      var scale = Math.min(availW / (treeWidth + 80), height / (treeHeight + 80), maxScale);
      var tx = axisReserve + (availW - treeWidth * scale) / 2 - treeX * scale;
      var ty = (height - treeHeight * scale) / 2 - treeY * scale;
      return d3.zoomIdentity.translate(tx, ty).scale(scale);
    }

    // ── Zoom ──
    var zoom = d3.zoom()
      .scaleExtent([0.3, 3])
      .on('zoom', function (event) {
        g.attr('transform', event.transform);
        placeGenAxis(event.transform);
      });

    svg.call(zoom);

    // Calculate actual tree bounds from layout
    var treeNodes = rootD3.descendants();
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    treeNodes.forEach(function (n) {
      var bounds = metrics.absoluteBounds(n);
      if (bounds.left < minX) minX = bounds.left;
      if (bounds.right > maxX) maxX = bounds.right;
      if (bounds.top < minY) minY = bounds.top;
      if (bounds.bottom > maxY) maxY = bounds.bottom;
    });
    var treeW = maxX - minX;
    var treeH = maxY - minY;
    svg.call(zoom.transform, frameTransform(minX, minY, treeW, treeH, 1));
    // ── Links ──
    var linkPath = d3.linkVertical()
      .x(function (d) { return d.x; })
      .y(function (d) { return d.y; });

    // Build a unique key per link using hierarchy node's data.data.id
    var links = g.selectAll('path.tree-link')
      .data(rootD3.links(), function (d) {
        return d.source.data.data.id + '-' + d.target.data.data.id;
      });
    links.exit().remove();
    var linksEnter = links.enter().append('path')
      .attr('class', 'tree-link')
      .attr('d', function (d) {
        return linkPath({ source: d.source, target: d.target });
      });
    links = linksEnter.merge(links);

    // ── Nodes ──
    var nodes = g.selectAll('g.node-group')
      .data(rootD3.descendants(), function (d) {
        // d.data.data.id = actual person id
        return d.data.data.id;
      });

    nodes.exit().remove();

    var nodesEnter = nodes.enter().append('g')
      .attr('class', 'node-group')
      .attr('transform', function (d) {
        return 'translate(' + d.x + ',' + d.y + ')';
      });

    // ── Render each node card ──
    // Merge enter + update, full redraw (clean)
    nodesEnter.merge(nodes).each(function (d) {
      var sel = d3.select(this);

      // Remove old card content for redraw
      sel.selectAll('.node-card').remove();
      sel.selectAll('.spouse-link-line').remove();

      // ★ d.data.data is the actual person object
      var p = d.data.data;
      var isMale = p.gender === 'male';
      var isRoot = p.id === hierarchyData.id;
      var isAdopted = p.courtesy_name === '继先';

      var lifeStr = '';
      if (p.birth_year) {
        lifeStr = p.birth_year + ' - ' + (p.death_year || '');
      }

      var genderSymbol = isMale ? '\u2642' : '\u2640';

      var cardClass = 'card-rect';
      if (isMale) cardClass += ' male';
      else cardClass += ' female';
      if (isRoot) cardClass += ' root';
      if (isAdopted) cardClass += ' adopted';

      var cardGroup = sel.append('g').attr('class', 'node-card');

      // Card background
      cardGroup.append('rect')
        .attr('class', cardClass)
        .attr('x', -cardW / 2)
        .attr('y', -cardH / 2)
        .attr('width', cardW)
        .attr('height', cardH);

      // Name
      var nameText = p.name;
      if (nameText && nameText.length > 6) nameText = nameText.slice(0, 5) + '\u2026';
      cardGroup.append('text')
        .attr('class', 'name-text')
        .attr('text-anchor', 'middle')
        .attr('x', 0)
        .attr('y', -12)
        .text(nameText || '');

      // Gender icon
      cardGroup.append('text')
        .attr('class', 'gender-icon')
        .attr('text-anchor', 'middle')
        .attr('x', 0)
        .attr('y', 6)
        .attr('fill', isMale ? '#7a8fa8' : '#c47a82')
        .text(genderSymbol);

      // Life years
      if (lifeStr) {
        cardGroup.append('text')
          .attr('class', 'life-text')
          .attr('text-anchor', 'middle')
          .attr('x', 0)
          .attr('y', 22)
          .text(lifeStr);
      }

      // Birth order tag
      if (p.birth_order_text) {
        var orderTag = cardGroup.append('g').attr('class', 'order-tag');
        var tagW = p.birth_order_text.length * 9 + 12;
        orderTag.append('rect')
          .attr('x', -cardW / 2 + 4)
          .attr('y', -cardH / 2 + 4)
          .attr('width', tagW)
          .attr('height', 16)
          .attr('rx', 3)
          .attr('ry', 3);
        orderTag.append('text')
          .attr('x', -cardW / 2 + 4 + 6)
          .attr('y', -cardH / 2 + 4 + 12)
          .attr('fill', '#6b5e55')
          .attr('font-size', '9px')
          .attr('font-family', 'inherit')
          .text(p.birth_order_text);
      }

      // Click handler
      cardGroup.on('click', function (event) {
        event.stopPropagation();
        openDetailPanel(p.id);
      });

      // ── Spouse display ──
      if (p.spouses && p.spouses.length) {
        p.spouses.forEach(function (sp, i) {
          var side = metrics.spouseCenter(i);
          var prevSide = i === 0 ? 0 : metrics.spouseCenter(i - 1);

          var spIsMale = sp.gender === 'male';
          var spLifeStr = '';
          if (sp.birth_year) {
            spLifeStr = sp.birth_year + ' - ' + (sp.death_year || '');
          }

          var spCardClass = 'card-rect';
          if (spIsMale) spCardClass += ' male';
          else spCardClass += ' female';

          var spouseG = sel.append('g').attr('class', 'node-card spouse-card')
            .attr('transform', 'translate(' + side + ', 0)');

          spouseG.append('rect')
            .attr('class', spCardClass)
            .attr('x', -cardW / 2)
            .attr('y', -cardH / 2)
            .attr('width', cardW)
            .attr('height', cardH);

          var spNameText = sp.name;
          if (spNameText && spNameText.length > 6) spNameText = spNameText.slice(0, 5) + '\u2026';
          spouseG.append('text')
            .attr('class', 'name-text')
            .attr('text-anchor', 'middle')
            .attr('x', 0)
            .attr('y', -12)
            .text(spNameText || '');

          spouseG.append('text')
            .attr('class', 'gender-icon')
            .attr('text-anchor', 'middle')
            .attr('x', 0)
            .attr('y', 6)
            .attr('fill', spIsMale ? '#7a8fa8' : '#c47a82')
            .text(spIsMale ? '\u2642' : '\u2640');

          if (spLifeStr) {
            spouseG.append('text')
              .attr('class', 'life-text')
              .attr('text-anchor', 'middle')
              .attr('x', 0)
              .attr('y', 22)
              .text(spLifeStr);
          }

          spouseG.on('click', function (event) {
            event.stopPropagation();
            openDetailPanel(sp.id);
          });

          // Spouse link line (dashed)
          sel.insert('line', ':first-child')
            .attr('class', 'spouse-link-line')
            .attr('x1', prevSide)
            .attr('y1', 0)
            .attr('x2', side)
            .attr('y2', 0)
            .attr('stroke', '#b8a99c')
            .attr('stroke-width', 1)
            .attr('stroke-dasharray', '3 2');
        });
      }
    });

    // ── Search ──
    var searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var query = this.value.trim().toLowerCase();
        if (!query) {
          svg.selectAll('.node-group').classed('hidden', false);
          return;
        }
        svg.selectAll('.node-group').each(function (d) {
          if (!d) return;
          // ★ d.data.data.name
          var name = d.data.data.name || '';
          var matches = name.toLowerCase().indexOf(query) !== -1;
          d3.select(this).classed('hidden', !matches);
        });
      });
    }

    // ── Zoom Controls ──
    var zoomInBtn = document.getElementById('zoom-in');
    var zoomOutBtn = document.getElementById('zoom-out');
    var zoomFitBtn = document.getElementById('zoom-fit');
    var exportBtn = document.getElementById('export-btn');

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () {
        svg.transition().duration(200).call(zoom.scaleBy, 1.3);
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () {
        svg.transition().duration(200).call(zoom.scaleBy, 0.7);
      });
    }
    if (zoomFitBtn) {
      zoomFitBtn.addEventListener('click', function () {
        var bounds = g.node().getBBox();
        if (!bounds.width || !bounds.height) return;
        svg.transition().duration(400).call(
          zoom.transform,
          frameTransform(bounds.x, bounds.y, bounds.width, bounds.height, 1.2)
        );
      });
    }
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        alert('导出功能即将推出。');
      });
    }

    // ── Resize ──
    function handleResize() {
      var r = container.getBoundingClientRect();
      if (r.width !== width || r.height !== height) {
        width = r.width;
        height = r.height;
        svg.attr('width', width).attr('height', height);
        shield.attr('width', axisReserve).attr('height', height);
      }
    }
    window.addEventListener('resize', handleResize);

    // ── Close panel on svg background click ──
    svg.on('click', function () {
      var panel = document.getElementById('detail-panel');
      if (panel) panel.classList.remove('open');
    });

    // ── Panel close button ──
    var panelClose = document.getElementById('panel-close');
    if (panelClose) {
      panelClose.addEventListener('click', function () {
        var panel = document.getElementById('detail-panel');
        if (panel) panel.classList.remove('open');
      });
    }
  }

  /* ─── Detail Panel ─── */
  function openDetailPanel(personId) {
    if (!fd || !fd.allPersons) return;

    var personMap = {};
    fd.allPersons.forEach(function (p) { personMap[p.id] = p; });

    var p = personMap[personId];
    if (!p) return;

    // Build personMap if not available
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

    if (p.birth_order_text) {
      html += '<div class="label">排行</div><div class="value"><span class="tag">' + escapeHtml(p.birth_order_text) + '</span></div>';
    }

    if (p.generation) {
      html += '<div class="label">世次</div><div class="value">第' + p.generation + '世</div>';
    }

    grid.innerHTML = html;

    // ── Relations ──
    var relContainer = document.getElementById('relations-container');
    if (!relContainer) return;
    relContainer.innerHTML = '';

    var parents = [];
    var children = [];
    var spouses = [];
    var siblings = [];

    (fd.allRelationships || []).forEach(function (r) {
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

    // Find siblings
    var myParentIds = parents.map(function (p) { return p.id; });
    myParentIds.forEach(function (parentId) {
      (fd.allRelationships || []).forEach(function (r) {
        if (r.type === 'parent_child' && r.parent === parentId && r.child !== personId) {
          var sibling = personMap[r.child];
          if (sibling) siblings.push({ id: sibling.id, name: sibling.name });
        }
      });
    });

    function buildRelSection(title, items) {
      if (!items.length) return '';
      var h = '<div class="relation-section"><h4>' + title + '</h4><ul class="relation-list">';
      items.forEach(function (item) {
        h += '<li>' + escapeHtml(item.name) + '</li>';
      });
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

    // Open panel
    var panel = document.getElementById('detail-panel');
    if (panel) panel.classList.add('open');
  }

  /* ─── Generation View ─── */

  /** personId → Person object */
  function genPersonMap() {
    var map = {};
    (fd.allPersons || []).forEach(function (p) { map[p.id] = p; });
    return map;
  }

  /** personId → spouse personId (bidirectional, first spouse only) */
  function genSpouseMap() {
    var map = {};
    (fd.allRelationships || []).forEach(function (r) {
      if (r.type !== 'spouse') return;
      if (!map[r.person1]) map[r.person1] = r.person2;
      if (!map[r.person2]) map[r.person2] = r.person1;
    });
    return map;
  }

  /** child personId → parent personId (first parent_child relation wins) */
  function genParentMap() {
    var map = {};
    (fd.allRelationships || []).forEach(function (r) {
      if (r.type === 'parent_child' && r.child && !map[r.child]) map[r.child] = r.parent;
    });
    return map;
  }

  /** Build one .person-card block (classes match generation.css). */
  function genPersonCardHtml(p, spouse) {
    var gender = p.gender === 'male' ? 'male' : 'female';
    var life = '';
    if (p.birth_year) life += p.birth_year;
    if (p.birth_year && p.death_year) life += ' - ';
    if (p.death_year) life += p.death_year;
    if (!life) life = p.birth_order_text || '';

    var h = '<div class="person-card" data-gender="' + gender + '">' +
      '<div class="card-main">' +
      '<div class="person-avatar">' + (p.gender === 'male' ? '\u2642' : '\u2640') + '</div>' +
      '<div class="person-info">' +
      '<div class="person-name">' + escapeHtml(p.name || '') + '</div>' +
      '<div class="person-detail">' + escapeHtml(life) + '</div>' +
      '</div></div>';
    if (spouse) {
      h += '<div class="card-spouses"><div class="spouse-row">' +
        '<span class="spouse-label">' + (spouse.gender === 'male' ? '夫' : '妻') + '</span>' +
        '<span class="spouse-name">' + escapeHtml(spouse.name || '') + '</span>' +
        '</div></div>';
    }
    h += '</div>';
    return h;
  }

  /** Render per-generation rows (gen-row / gen-label / gen-members) into #gen-main-container. */
  function renderGenerationView() {
    var container = document.getElementById('gen-main-container');
    if (!container) return;

    var persons = genPersonMap();
    var spouses = genSpouseMap();
    var parents = genParentMap();

    var gens = (fd.generations || []).slice().sort(function (a, b) {
      return a.number - b.number;
    });

    container.innerHTML = '';

    function sortPersons(list) {
      list.sort(function (a, b) {
        var oa = a.birth_order || (a.birth_year || 9999);
        var ob = b.birth_order || (b.birth_year || 9999);
        return oa - ob;
      });
    }

    function appendGroup(groupDiv, list) {
      sortPersons(list);
      list.forEach(function (p) {
        var unit = document.createElement('div');
        unit.className = 'family-unit';
        unit.dataset.id = p.id;
        var spouseId = spouses[p.id];
        unit.innerHTML = genPersonCardHtml(p, spouseId ? persons[spouseId] : null);
        unit.addEventListener('click', function () {
          openDetailPanel(p.id);
        });
        groupDiv.appendChild(unit);
      });
    }

    gens.forEach(function (gen) {
      var row = document.createElement('div');
      row.className = 'gen-row';

      var label = document.createElement('div');
      label.className = 'gen-label';
      var num = document.createElement('span');
      num.className = 'gen-number';
      num.textContent = String(gen.number);
      var name = document.createElement('span');
      name.className = 'gen-name';
      name.textContent = gen.name || '世代';
      label.appendChild(num);
      label.appendChild(name);
      row.appendChild(label);

      var members = document.createElement('div');
      members.className = 'gen-members';

      // Group siblings by their parent; parentless persons form one root group.
      var groups = {};
      var rootList = [];
      (gen.persons || []).forEach(function (p) {
        var pid = parents[p.id];
        if (!pid) { rootList.push(p); return; }
        (groups[pid] = groups[pid] || []).push(p);
      });

      function makeSiblingGroup(pid, list) {
        var groupDiv = document.createElement('div');
        groupDiv.className = 'sibling-group';
        if (pid) groupDiv.dataset.parent = pid;
        appendGroup(groupDiv, list);
        return groupDiv;
      }

      if (rootList.length) members.appendChild(makeSiblingGroup(null, rootList));
      Object.keys(groups).sort().forEach(function (pid) {
        members.appendChild(makeSiblingGroup(pid, groups[pid]));
      });

      row.appendChild(members);
      container.appendChild(row);
    });

    // ── Search (filter family units by name) ──
    var searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var q = this.value.trim().toLowerCase();
        var units = container.querySelectorAll('.family-unit');
        for (var i = 0; i < units.length; i++) {
          var u = units[i];
          if (!q) { u.style.display = ''; continue; }
          u.style.display = (u.textContent || '').toLowerCase().indexOf(q) !== -1 ? '' : 'none';
        }
      });
    }
  }

  /* ─── Boot ─── */
  // Expose for debugging
  window.initTree = initTree;
  window.openDetailPanel = openDetailPanel;

  // Transition through states
  var states = ['loading', 'normal', 'empty', 'error'];
  var stateIdx = 0;

  // Start: show loading, then transition
  setTimeout(function () {
    if (!mainEl) return;
    if (fd && fd.allPersons && fd.allPersons.length > 0) {
      mainEl.setAttribute('data-state', 'normal');
      try {
        if ((window.templateName || 'modern') === 'generation') {
          renderGenerationView();
        } else {
          initTree();
        }
      } catch (e) {
        mainEl.setAttribute('data-state', 'error');
        var em = document.getElementById('error-message');
        if (em) em.textContent = e.message || '未知错误';
        console.error('initTree error:', e);
      }
    } else {
      mainEl.setAttribute('data-state', 'empty');
    }
  }, 600);

})();
