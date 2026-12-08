/**
 * 导出站交互 —— 融合版世代名录。
 *
 * 一页四件事：
 *   1. 按世分行的名录：左列（窄屏为吸顶横条）世代标签，右侧本世代全部夫妻合卡排开；
 *   2. **单击卡片 = 打开详情**（抽屉 / 手机底部 Action Sheet）；卡片右上角的「系」钮才是
 *      「血缘聚焦 / 取消聚焦」——语义不再叠在同一手势上，紧凑态也点得开详情；
 *   3. 聚焦后按需画血脉连线：向上溯完生父 + 嗣父，向下递归整支后代子树
 *      （亲生子女 + 嗣子），两者共用同一套「父→子」边，带 visited 防环；
 *   4. 整体缩放：工具栏 − / 比例 / + / 总览，以及 Ctrl(⌘) + 滚轮。
 *
 * 数据契约是 `window.familyData`（见 src/renderer/family-view.ts）。
 *
 * 缩放的两条硬约束：
 *   - `transform: scale()` 不改变布局尺寸，所以外层 `.gen-stage` 必须显式设成
 *     「自然尺寸 × zoom」，否则缩小后右下留一大块空白滚动区、放大后滚不到内容；
 *   - 连线层 `.lineage-overlay` 是 `.gen-board` 的子节点，跟着一起被缩放，因此卡片
 *     锚点必须把视觉像素**除以 zoom** 还原成未缩放的自然坐标。
 */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  /** 单世主卡数超过它，默认收成紧凑态（一行放不下就靠横向滚动）。 */
  var COMPACT_THRESHOLD = 8;
  /** 缩放区间与单步幅度：太小读不清字，太大一屏只剩一张卡。 */
  var ZOOM_MIN = 0.4;
  var ZOOM_MAX = 1.5;
  var ZOOM_STEP = 0.1;
  /** 与 generation.css 的窄屏断点对齐：此宽度以下卡片单列竖排，不留横向滚动。 */
  var MOBILE_MAX_WIDTH = 820;

  var fd = window.familyData;
  var mainEl = document.querySelector('.main');
  var panelController = null;
  var container = null;
  /** 滚动画布内的尺寸包装（显式宽高 = 自然尺寸 × zoom）与内容板（只做 scale）。 */
  var stage = null;
  var board = null;
  var model = null;
  var focus = null;
  var bound = false;
  /** 用户级密度设置（`detail` / `compact`）；逐卡解析后的结果写在 `data-mode` 上。 */
  var density = 'detail';
  /** 当前缩放比例（1 = 100%）；始终落在 [ZOOM_MIN, ZOOM_MAX]。 */
  var zoom = 1;
  /** 用户手动切过密度后，resize 不再按新宽度自动改（否则会突袭用户的选择）。 */
  var densityPinned = false;
  /** 世代跳转栏当前高亮的世代号（只在变化时改 DOM）。 */
  var activeGeneration = '';

  /* ─── 小工具 ─── */

  function escapeHtml(str) {
    if (str == null) return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(String(str)));
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pushUnique(map, key, value) {
    var list = map[key];
    if (!list) map[key] = list = [];
    if (list.indexOf(value) === -1) list.push(value);
  }

  function byNumber(a, b) {
    return a.number - b.number;
  }

  function byRank(a, b) {
    var oa = a.birth_order != null ? a.birth_order : a.birth_year != null ? a.birth_year : 9999;
    var ob = b.birth_order != null ? b.birth_order : b.birth_year != null ? b.birth_year : 9999;
    if (oa !== ob) return oa - ob;
    return String(a.id).localeCompare(String(b.id));
  }

  /* ─── 数据索引 ─── */

  /**
   * 把扁平的 persons + relationships 归成卡片与血脉都需要的几张表。
   * `adoption_out` 先收，`parent_child` 里与嗣父重合的边只用于落位，不算生父。
   */
  function buildModel(data) {
    var person = {};
    var generation = {};
    var spouseOf = {};
    var bioParentOf = {};
    var adoptersOf = {};
    var bioChildrenOf = {};
    var adoptedChildrenOf = {};
    var adoptedPairs = {};
    var placementParentOf = {};

    (data.allPersons || []).forEach(function (p) { person[p.id] = p; });
    (data.generations || []).forEach(function (gen) {
      (gen.persons || []).forEach(function (p) { generation[p.id] = gen.number; });
    });

    (data.allRelationships || []).forEach(function (rel) {
      if (rel.type !== 'adoption_out') return;
      adoptedPairs[rel.adoptive_child + '|' + rel.adoptive_parent] = true;
      pushUnique(adoptersOf, rel.adoptive_child, rel.adoptive_parent);
      pushUnique(adoptedChildrenOf, rel.adoptive_parent, rel.adoptive_child);
    });

    (data.allRelationships || []).forEach(function (rel) {
      if (rel.type === 'parent_child') {
        if (adoptedPairs[rel.child + '|' + rel.parent]) return;
        if (!bioParentOf[rel.child]) bioParentOf[rel.child] = rel.parent;
        pushUnique(bioChildrenOf, rel.parent, rel.child);
      } else if (rel.type === 'spouse') {
        pushUnique(spouseOf, rel.person1, rel.person2);
        pushUnique(spouseOf, rel.person2, rel.person1);
      }
    });

    Object.keys(person).forEach(function (id) {
      if (bioParentOf[id]) placementParentOf[id] = bioParentOf[id];
      else if (adoptersOf[id] && adoptersOf[id].length) placementParentOf[id] = adoptersOf[id][0];
    });

    return {
      person: person,
      generation: generation,
      spouseOf: spouseOf,
      bioParentOf: bioParentOf,
      adoptersOf: adoptersOf,
      bioChildrenOf: bioChildrenOf,
      adoptedChildrenOf: adoptedChildrenOf,
      placementParentOf: placementParentOf,
    };
  }

  function personOf(id) {
    return model && model.person ? model.person[id] || null : null;
  }

  function generationOf(id) {
    var n = model && model.generation ? model.generation[id] : undefined;
    return n || 0;
  }

  /** 生父 + 嗣父，带「是否嗣父边」标记。 */
  function parentEntriesOf(id) {
    var out = [];
    var bio = model.bioParentOf[id];
    if (bio) out.push({ id: bio, adoptive: false });
    (model.adoptersOf[id] || []).forEach(function (parentId) {
      if (!out.some(function (entry) { return entry.id === parentId; })) {
        out.push({ id: parentId, adoptive: true });
      }
    });
    return out;
  }

  /** 直接子女：亲生 + 嗣子；同一孩子只出一张卡。 */
  function childEntriesOf(id) {
    var out = [];
    var seen = {};
    (model.bioChildrenOf[id] || []).forEach(function (childId) {
      if (seen[childId]) return;
      seen[childId] = true;
      out.push({ id: childId, adoptive: false });
    });
    (model.adoptedChildrenOf[id] || []).forEach(function (childId) {
      if (seen[childId]) return;
      seen[childId] = true;
      out.push({ id: childId, adoptive: true });
    });
    return out;
  }

  /**
   * 完整向上祖先链：沿生父 + 嗣父逐级上溯，`visited` 防收养 / 转录造成的环。
   * 每条记录带 `child`，正好对应一条需要画的祖先连线。
   */
  function traceAncestors(id) {
    var chain = [];
    var visited = {};
    visited[id] = true;
    var queue = [{ id: id, depth: 0 }];

    while (queue.length) {
      var current = queue.shift();
      parentEntriesOf(current.id).forEach(function (parent) {
        if (visited[parent.id]) return;
        visited[parent.id] = true;
        chain.push({
          id: parent.id,
          child: current.id,
          depth: current.depth + 1,
          adoptive: parent.adoptive,
        });
        queue.push({ id: parent.id, depth: current.depth + 1 });
      });
    }
    return chain;
  }

  /**
   * 完整向下后代子树：沿亲生子女 + 嗣子逐级下探，`visited` 防环，边按
   * `parent|child|adoptive` 去重（同一条边只画一次，但跨父的边各自保留）。
   * 每条记录带 `parent`，正好对应一条需要画的后代连线。
   */
  function traceDescendants(id) {
    var subtree = [];
    var visited = {};
    var seenEdges = {};
    visited[id] = true;
    var queue = [{ id: id, depth: 0 }];

    while (queue.length) {
      var current = queue.shift();
      childEntriesOf(current.id).forEach(function (child) {
        var key = current.id + '|' + child.id + '|' + (child.adoptive ? 1 : 0);
        if (!seenEdges[key]) {
          seenEdges[key] = true;
          subtree.push({
            id: child.id,
            parent: current.id,
            depth: current.depth + 1,
            adoptive: child.adoptive,
          });
        }
        // 已经展开过的节点不再下探，但上面那条边仍要记（同一孩子可能有多个父）。
        if (visited[child.id]) return;
        visited[child.id] = true;
        queue.push({ id: child.id, depth: current.depth + 1 });
      });
    }
    return subtree;
  }

  /* ─── 卡片文案 ─── */

  /** 生卒：兼容「明永乐年间」这类自由文本与数字年份。 */
  function lifeText(person) {
    var born = person.birth_text || (person.birth_year != null ? String(person.birth_year) : '');
    var died = person.death_text || (person.death_year != null ? String(person.death_year) : '');
    if (born && died) return born + ' — ' + died;
    return born || died;
  }

  /** 子女栏：每个孩子带自己的排行前缀（排行只在这里出现，本人卡标题行不再重复）。 */
  function childrenHtml(id) {
    var entries = childEntriesOf(id);
    if (!entries.length) return '';

    var items = entries
      .slice()
      .sort(function (a, b) {
        var pa = personOf(a.id) || { id: a.id };
        var pb = personOf(b.id) || { id: b.id };
        return byRank(pa, pb);
      })
      .map(function (entry) {
        var child = personOf(entry.id);
        if (!child) return '';
        var rank = String(child.birth_order_text == null ? '' : child.birth_order_text).trim();
        return '<span class="child-item">' +
          (rank ? '<span class="child-rank">' + escapeHtml(rank) + '</span>' : '') +
          '<span class="child-name">' + escapeHtml(child.name) + '</span>' +
          (entry.adoptive ? '<span class="child-adopted">嗣</span>' : '') +
        '</span>';
      })
      .filter(Boolean);

    if (!items.length) return '';
    // 项间分隔交给样式（flex gap），不放「·」：换行时不会在行首挂一个孤点。
    return '<footer class="card-children">' +
      '<span class="card-children-label">子女</span>' +
      items.join('') +
    '</footer>';
  }

  function generationTitle(gen) {
    var name = (gen.name || '').trim();
    if (!name) return '第' + gen.number + '世';
    return /^第.+世$/.test(name) ? name : '第' + gen.number + '世 · ' + name;
  }

  /* ─── 卡片 HTML ─── */

  /**
   * 标题行徽章：只留「嗣」「适某」这类**必要**特殊标记。
   * 排行（长子 / 次子 / 长女…）不在这里出现——它属于父卡子女栏，本人卡重复一次只会干扰。
   */
  function badgesOf(person) {
    var badges = [];
    var adopters = model.adoptersOf[person.id] || [];
    if (adopters.length) {
      var from = adopters.map(function (id) {
        var parent = personOf(id);
        return parent ? parent.name : '';
      }).filter(Boolean);
      badges.push(
        '<span class="badge badge-adopted" title="出嗣 / 过继' +
          (from.length ? '：' + escapeAttr(from.join('、')) : '') + '">嗣</span>',
      );
    }
    if (person.married_to) {
      // `o` 表只记丈夫名；若转录时带了口字头的「适」，这里只保留去向。
      var marriedTo = String(person.married_to).trim();
      if (marriedTo.charAt(0) === '适') marriedTo = marriedTo.slice(1).trim();
      if (marriedTo) {
        badges.push('<span class="badge badge-married-out">适 ' + escapeHtml(marriedTo) + '</span>');
      }
    }
    return badges.join('');
  }

  function spousesHtml(person) {
    var spouses = (model.spouseOf[person.id] || [])
      .map(personOf)
      .filter(Boolean);
    if (!spouses.length) return '';

    var items = spouses.map(function (spouse) {
      var label = spouse.gender === 'male' ? '夫' : '配';
      return '<span class="spouse-item">' +
        '<span class="spouse-label">' + label + '</span>' +
        '<button type="button" class="spouse-name" data-spouse-id="' + escapeAttr(spouse.id) + '">' +
          escapeHtml(spouse.name) +
        '</button>' +
      '</span>';
    });
    // 配偶之间同样只用样式里的 gap 分隔，不在换行时留下行首孤点。
    return '<div class="card-spouses">' + items.join('') + '</div>';
  }

  /**
   * 详览卡只有四层：标题行（姓名 / 字 / 特殊标记 / 聚焦钮）、1 行生卒、配偶栏、子女栏。
   * 备注（`story`）不上卡 —— 长文本会把卡片撑变形，它属于右侧详情抽屉。
   */
  function cardHtml(person) {
    var gender = person.gender === 'male' ? 'male' : 'female';
    var life = lifeText(person);

    var html = '<article class="person-card" data-gender="' + gender + '">';
    html += '<div class="card-head">' +
      '<span class="person-name">' + escapeHtml(person.name) + '</span>';
    if (person.courtesy_name) {
      html += '<span class="person-zi">字 ' + escapeHtml(person.courtesy_name) + '</span>';
    }
    html += badgesOf(person);
    // 右上角小方钮专管血缘聚焦：卡片本身的单击留给「打开详情」。
    html += '<button type="button" class="card-focus" data-focus="' + escapeAttr(person.id) + '"' +
      ' aria-pressed="false" title="血缘聚焦" aria-label="血缘聚焦：' + escapeAttr(person.name) + '">系</button>';
    html += '</div>';
    if (life) {
      html += '<div class="card-body"><span class="person-life">' + escapeHtml(life) + '</span></div>';
    }

    html += spousesHtml(person);

    html += childrenHtml(person.id);

    html += '</article>';
    return html;
  }

  function searchTextOf(person) {
    var parts = [person.name || '', person.courtesy_name || '', person.story || ''];
    (model.spouseOf[person.id] || []).forEach(function (id) {
      var spouse = personOf(id);
      if (spouse) parts.push(spouse.name || '');
    });
    return parts.join(' ').toLowerCase();
  }

  function unitHtml(person) {
    var search = searchTextOf(person);
    return '<div class="family-unit" data-id="' + escapeAttr(person.id) + '" data-mode="detail" data-search="' +
      escapeAttr(search) + '">' +
      cardHtml(person) +
    '</div>';
  }

  /* ─── 名录渲染 ─── */

  /** 娶入的配氏（有同世丈夫）不单独占格，跟在丈夫卡片里。 */
  function followsHusband(person) {
    if (person.gender !== 'female') return false;
    return (model.spouseOf[person.id] || []).some(function (id) {
      var spouse = personOf(id);
      return !!spouse && spouse.gender === 'male';
    });
  }

  function siblingGroupHtml(parentId, list, gen) {
    var head = '';
    if (parentId) {
      var parent = personOf(parentId);
      if (parent) {
        head = '<div class="sibling-group-head"><span class="sibling-group-name">' +
          escapeHtml(parent.name) + ' 房</span><span class="sibling-group-count">' + list.length + '</span></div>';
      }
    }
    var units = list.slice().sort(byRank).map(unitHtml).join('');
    return '<div class="sibling-group"' + (parentId ? ' data-parent="' + escapeAttr(parentId) + '"' : '') + '>' +
      head + '<div class="sibling-group-body">' + units + '</div>' +
    '</div>';
  }

  function generationSectionHtml(gen) {
    var persons = (gen.persons || []).slice();
    var groups = {};
    var roots = [];

    persons.forEach(function (person) {
      if (followsHusband(person)) return;
      var parentId = model.placementParentOf[person.id];
      if (!parentId) { roots.push(person); return; }
      (groups[parentId] = groups[parentId] || []).push(person);
    });

    var trackHtml = '';
    if (roots.length) trackHtml += siblingGroupHtml(null, roots, gen);
    Object.keys(groups).sort().forEach(function (parentId) {
      trackHtml += siblingGroupHtml(parentId, groups[parentId], gen);
    });

    var char = gen.char ? '<span class="gen-char">字辈 · ' + escapeHtml(gen.char) + '</span>' : '';
    var name = (gen.name || '').trim();
    var nameHtml = name && name !== '第' + gen.number + '世'
      ? '<span class="gen-name">' + escapeHtml(name) + '</span>'
      : '';

    // 一世一行：左侧 sticky 世代标签（世号 / 世名 / 字辈 / 人数），右侧单行卡片带。
    return '<section class="gen-section" data-generation="' + gen.number + '" id="gen-section-' + gen.number + '" aria-label="' + escapeAttr(generationTitle(gen)) + '">' +
      '<div class="gen-row">' +
        '<div class="gen-rail">' +
          '<span class="gen-number">第' + gen.number + '世</span>' +
          nameHtml + char +
          '<span class="gen-count">' + persons.length + ' 人</span>' +
        '</div>' +
        '<div class="gen-track">' + trackHtml + '</div>' +
      '</div>' +
    '</section>';
  }

  function renderGenerationView() {
    container = document.getElementById('gen-main-container');
    if (!container) return;

    model = buildModel(fd);
    var gens = (fd.generations || []).slice().sort(byNumber);
    // 三层结构：滚动画布（.gen-main）→ 尺寸包装（.gen-stage）→ 内容板（.gen-board）。
    // 内容板宽度 = 最宽的一世，横向滚动时世代分隔线才不断裂。
    container.innerHTML =
      '<div class="gen-stage"><div class="gen-board">' +
        gens.map(generationSectionHtml).join('') +
      '</div></div>';
    stage = container.querySelector('.gen-stage');
    board = container.querySelector('.gen-board');

    applyDensity(defaultDensity(), { silent: true });
    applyZoom(zoom, { silent: true });

    if (!bound) {
      bindInteractions();
      bound = true;
    }
  }

  /* ─── 整体缩放 ─── */

  function clampZoom(value) {
    if (!isFinite(value)) return 1;
    var rounded = Math.round(value * 100) / 100;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, rounded));
  }

  /** 窄屏（单列竖排）：卡片宽度 100%，不需要横向滚动，自然宽就是视口宽。 */
  function isSingleColumn() {
    return !!container && (container.clientWidth || 0) <= MOBILE_MAX_WIDTH;
  }

  /**
   * 同步缩放与滚动范围。
   * 内容板只负责视觉缩放（`transform: scale`），外层包装负责真实占位：宽高写成
   * `自然尺寸 × zoom`，否则缩小后滚动区仍按原尺寸撑着（右下大片空白），放大后
   * 又滚不到右下的内容。
   */
  function syncStage() {
    if (!container || !board || !stage) return;
    board.style.transform = 'scale(' + zoom + ')';
    // 量「自然尺寸」：先放开宽度约束取内容本身需要的宽（transform 不影响布局值）。
    // 必须用 offsetWidth / offsetHeight 而不是 scrollWidth —— 后者会被挂在板内的
    // 连线层（绝对定位、宽度 = 上一轮自然宽）撑大，形成「越缩越宽」的棘轮。
    board.style.width = '';
    var contentWidth = board.offsetWidth || board.scrollWidth || 0;
    // 版面至少铺满视口：换算回未缩放坐标系，缩小时也不留白。
    // 窄屏是单列竖排，内容 max-content 会比视口宽（卡片百分比宽度解析出来的假值），
    // 所以一律以视口宽为准，否则会出现被裁掉的横向溢出。
    var viewportWidth = container.clientWidth || 0;
    var naturalWidth = isSingleColumn()
      ? Math.ceil(viewportWidth / zoom)
      : Math.max(contentWidth, Math.ceil(viewportWidth / zoom));
    board.style.width = naturalWidth + 'px';
    var naturalHeight = board.offsetHeight || board.scrollHeight || 0;
    stage.style.width = Math.round(naturalWidth * zoom) + 'px';
    stage.style.height = Math.round(naturalHeight * zoom) + 'px';
    syncZoomLabel();
  }

  /** 内容板在不缩放时需要的宽度（总览算比例的分子）。 */
  function naturalContentWidth() {
    if (!board) return 0;
    // 单列竖排时「内容宽」就是视口宽：总览不应把手机上的卡缩得更小。
    if (isSingleColumn()) return container ? container.clientWidth || 0 : 0;
    var previous = board.style.width;
    board.style.width = '';
    var width = board.offsetWidth || board.scrollWidth || 0;
    board.style.width = previous;
    return width;
  }

  /** 总览：把最宽的一世缩到当前视口宽度，比例限制在 40%–150%。 */
  function fitZoom() {
    var viewport = container ? container.clientWidth || 0 : 0;
    var content = naturalContentWidth();
    if (!viewport || !content) return 1;
    return clampZoom(viewport / content);
  }

  function syncZoomLabel() {
    var button = document.getElementById('zoom-reset');
    if (!button) return;
    var percent = Math.round(zoom * 100) + '%';
    var hint = '当前缩放 ' + percent + '，点击重置为 100%';
    if (button.textContent !== percent) button.textContent = percent;
    button.setAttribute('aria-label', hint);
    button.setAttribute('title', hint);
  }

  /** 应用缩放；`silent` 用于首次渲染（此时还没连上焦点，不必重绘）。 */
  function applyZoom(next, options) {
    zoom = clampZoom(next);
    // `data-zoom` 是调试 / 测试用的可观测面（百分比整数），样式不依赖它。
    if (container) container.setAttribute('data-zoom', String(Math.round(zoom * 100)));
    syncStage();
    if (!options || !options.silent) refreshLineage();
  }

  function bindZoom() {
    var out = document.getElementById('zoom-out');
    var plus = document.getElementById('zoom-in');
    var reset = document.getElementById('zoom-reset');
    var fit = document.getElementById('zoom-fit');

    if (out) out.addEventListener('click', function () { applyZoom(zoom - ZOOM_STEP); });
    if (plus) plus.addEventListener('click', function () { applyZoom(zoom + ZOOM_STEP); });
    if (reset) reset.addEventListener('click', function () { applyZoom(1); });
    if (fit) fit.addEventListener('click', function () { applyZoom(fitZoom()); });
    syncZoomLabel();

    // Ctrl / ⌘ + 滚轮：方向与浏览器原生缩放一致（向上放大）。
    if (container) {
      container.addEventListener('wheel', function (event) {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        applyZoom(zoom + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
      }, { passive: false });
    }
  }

  /* ─── 双态卡片（详览 / 紧凑） ─── */

  /** 默认密度：单世主卡数 > 8 收成紧凑，否则详览。 */
  function defaultDensity() {
    var max = 0;
    var sections = container ? container.querySelectorAll('.gen-section') : [];
    for (var i = 0; i < sections.length; i++) {
      var count = sections[i].querySelectorAll('.family-unit').length;
      if (count > max) max = count;
    }
    return max > COMPACT_THRESHOLD ? 'compact' : 'detail';
  }

  /**
   * 逐卡解析密度：紧凑态下，聚焦链（本人 + 祖先 + 直系子女）自动展开为详览大卡，
   * 其余无关卡保持紧凑。`data-mode` 是 CSS 与连线测量共用的唯一真相。
   */
  function syncModes() {
    eachUnit(function (unit) {
      var mode = 'detail';
      if (density === 'compact') {
        var related = unit.classList.contains('is-focus') ||
          unit.classList.contains('is-ancestor') ||
          unit.classList.contains('is-descendant');
        mode = related ? 'detail' : 'compact';
      }
      if (unit.getAttribute('data-mode') !== mode) unit.setAttribute('data-mode', mode);
    });
  }

  /** 切换 / 初始化密度；`silent` 用于首次渲染时不改动按钮文案以外的状态。 */
  function applyDensity(next, options) {
    if (!container) return;
    density = next === 'compact' ? 'compact' : 'detail';
    container.setAttribute('data-density', density);
    syncModes();
    syncDensityToggle();
    if (!options || !options.silent) refreshLineage();
  }

  function syncDensityToggle() {
    var button = document.getElementById('density-toggle');
    if (!button) return;
    var compact = density === 'compact';
    button.setAttribute('aria-pressed', compact ? 'true' : 'false');
    button.setAttribute('title', compact ? '当前紧凑：点击切换为详览' : '当前详览：点击切换为紧凑');
    var label = button.querySelector('.density-toggle-label');
    if (label) label.textContent = compact ? '紧凑' : '详览';
  }

  function bindDensityToggle() {
    var button = document.getElementById('density-toggle');
    if (!button) return;
    button.addEventListener('click', function () {
      densityPinned = true;
      applyDensity(density === 'compact' ? 'detail' : 'compact');
    });
    syncDensityToggle();
  }

  /* ─── 聚焦与连线 ─── */

  function findUnit(id) {
    if (!container) return null;
    var units = container.querySelectorAll('.family-unit');
    for (var i = 0; i < units.length; i++) {
      if (units[i].getAttribute('data-id') === id) return units[i];
    }
    return null;
  }

  function eachUnit(callback) {
    if (!container) return;
    var units = container.querySelectorAll('.family-unit');
    for (var i = 0; i < units.length; i++) callback(units[i]);
  }

  /** 平滑曲线：严格从父卡底边中点出发，落到子卡顶边中点。 */
  function curvePath(from, to) {
    var x1 = round(from.x);
    var y1 = round(from.y);
    var x2 = round(to.x);
    var y2 = round(to.y);
    var direction = y2 >= y1 ? 1 : -1;
    var bend = Math.max(18, Math.abs(y2 - y1) / 2) * direction;
    return 'M ' + x1 + ' ' + y1 +
      ' C ' + x1 + ' ' + round(y1 + bend) +
      ', ' + x2 + ' ' + round(y2 - bend) +
      ', ' + x2 + ' ' + y2;
  }

  function round(value) {
    return Math.round(value * 10) / 10;
  }

  function ensureOverlay() {
    if (!board) return null;
    var svg = board.querySelector('svg.lineage-overlay');
    if (!svg) {
      svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'lineage-overlay');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      board.insertBefore(svg, board.firstChild);
    }
    // 连线层坐标 = 内容板的**自然坐标**（未缩放）；transform 由内容板统一施加。
    // 同样避开 scrollWidth：连线层自己就是内容板的子节点，用它会自我撑大。
    var width = board.offsetWidth || board.scrollWidth || 1;
    var height = board.offsetHeight || board.scrollHeight || 1;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    return svg;
  }

  /**
   * 卡片相对 `.gen-board` 原点的锚点；`side` 取 `top`（顶边中点）或 `bottom`（底边中点）。
   *
   * 关键：内容板整体被 `scale(zoom)` 缩放，矩形的宽高与坐标都是**视觉像素**，必须除以
   * zoom 还原回自然坐标，否则 60% / 120% 时连线端点会离卡片真实的顶 / 底边中点越偏越远。
   */
  function cardAnchor(id, side) {
    var unit = findUnit(id);
    if (!unit || !board) return null;
    var card = unit.querySelector('.person-card') || unit;
    var cardRect = card.getBoundingClientRect();
    var boardRect = board.getBoundingClientRect();
    var left = (cardRect.left - boardRect.left) / zoom;
    var top = (cardRect.top - boardRect.top) / zoom;
    var width = (cardRect.width || 0) / zoom;
    var height = (cardRect.height || 0) / zoom;
    return { x: left + width / 2, y: side === 'bottom' ? top + height : top };
  }

  function drawLineage() {
    if (!container) return;
    var svg = ensureOverlay();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    if (!focus) {
      svg.style.display = 'none';
      return;
    }
    svg.style.display = '';

    // `focus.edges` 已经是「祖先链 + 整支后代子树」的全部父→子边（已去重）。
    focus.edges.forEach(function (edge) {
      var from = cardAnchor(edge.from, 'bottom');
      var to = cardAnchor(edge.to, 'top');
      if (!from || !to) return;
      var path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', curvePath(from, to));
      path.setAttribute('class', 'lineage-link lineage-link-' + edge.kind +
        (edge.adoptive ? ' lineage-link-adoptive' : ''));
      svg.appendChild(path);
    });
  }

  /**
   * 布局变化后重绘连线：逐卡密度、统一卡高、卡片宽高与同行横坐标都变了，必须重测。
   * 双 rAF 等浏览器真正重排完再量一次（首帧先同步画一版，交互不留空窗）。
   */
  function refreshLineage() {
    syncModes();
    syncStage();
    drawLineage();
    scheduleRedraw();
  }

  function scheduleRedraw() {
    var raf = window.requestAnimationFrame;
    if (typeof raf !== 'function') {
      setTimeout(safeDraw, 0);
      return;
    }
    // 双 rAF：等样式重算 + 布局完成，卡片宽高与同行横坐标已是最终值。
    raf(function () {
      raf(safeDraw);
    });
  }

  /** 延后重绘的保护：页面可能已销毁（测试 / 换页），没容器就不画。 */
  function safeDraw() {
    if (!container || !container.isConnected) return;
    try {
      drawLineage();
    } catch (error) {
      /* 布局不可用时静默：下一次交互会重新绘制 */
    }
  }

  function setFocusBar(person) {
    var bar = document.getElementById('lineage-focus-bar');
    var summary = document.getElementById('lineage-focus-summary');
    if (!bar || !summary) return;
    var depth = focus.ancestors.reduce(function (max, entry) {
      return Math.max(max, entry.depth);
    }, 0);
    summary.textContent = '已聚焦：' + person.name + '（第' + generationOf(person.id) + '世）' +
      ' · 追溯 ' + depth + ' 代祖先 · ' + focus.descendantCount + ' 位后代';
    bar.hidden = false;
  }

  function clearFocus() {
    var hadFocus = !!focus;
    focus = null;
    if (!container) return;
    container.classList.remove('lineage-active');
    eachUnit(function (unit) {
      unit.classList.remove('is-focus', 'is-ancestor', 'is-descendant');
    });
    syncFocusButtons();
    var bar = document.getElementById('lineage-focus-bar');
    if (bar) bar.hidden = true;
    // 展开的卡要收回紧凑态 → 卡宽与占位高度都变了，必须重解析密度、重算卡高与
    // 外层占位（否则缩小后的滚动区会留着旧高度），再重绘。
    syncModes();
    syncStage();
    if (hadFocus) {
      drawLineage();
      scheduleRedraw();
    }
  }

  function applyFocus(id) {
    var person = personOf(id);
    if (!person || !container) return;
    clearFocus();

    var ancestors = traceAncestors(id);
    var descendants = traceDescendants(id);
    var ancestorIds = {};
    var descendantIds = {};
    ancestors.forEach(function (entry) { ancestorIds[entry.id] = true; });
    descendants.forEach(function (entry) { descendantIds[entry.id] = true; });

    // 连线集合 = 本人 + 完整祖先链 + 整支后代子树；集合内每一对「生父 / 嗣父 → 子」
    // 都画一条。边身份是「父 | 子 | 是否嗣父边」，同一条边只画一次。
    // 选中的人自己也进连线集合，但不算「祖先」，以免主高亮被祖先样式覆盖。
    var lineNodes = {};
    lineNodes[id] = true;
    ancestors.forEach(function (entry) { lineNodes[entry.id] = true; });
    descendants.forEach(function (entry) { lineNodes[entry.id] = true; });
    var edges = [];
    var seenEdges = {};
    Object.keys(lineNodes).forEach(function (childId) {
      parentEntriesOf(childId).forEach(function (parent) {
        if (!lineNodes[parent.id]) return;
        var key = parent.id + '|' + childId + '|' + (parent.adoptive ? 1 : 0);
        if (seenEdges[key]) return;
        seenEdges[key] = true;
        edges.push({
          from: parent.id,
          to: childId,
          // 子节点是本人或在祖先链上 → 祖先边；其余（整支后代子树）都是后代边。
          kind: childId === id || ancestorIds[childId] ? 'ancestor' : 'descendant',
          adoptive: parent.adoptive,
        });
      });
    });

    // 高亮集合里每一对「生父 / 嗣父 → 子」都画一条，但人数只算人不算边
    // （守荣既是文昇的亲生子又是文起的嗣子，只应算 1 位后代）。
    var descendantCount = Object.keys(descendantIds).length;
    focus = { id: id, ancestors: ancestors, descendants: descendants, descendantCount: descendantCount, edges: edges };
    container.classList.add('lineage-active');
    eachUnit(function (unit) {
      var unitId = unit.getAttribute('data-id');
      unit.classList.toggle('is-focus', unitId === id);
      unit.classList.toggle('is-ancestor', !!ancestorIds[unitId]);
      // 环上的节点可能两边都在，祖先样式优先（祖先链是主视角）。
      unit.classList.toggle('is-descendant', !!descendantIds[unitId] && !ancestorIds[unitId]);
    });

    setFocusBar(person);
    syncFocusButtons();
    // 紧凑态下聚焦会把本人 / 祖先 / 整支后代子树展开成详览大卡（宽度变了），所以先
    // 同步密度再测量重绘；随后的双 rAF 负责重排完成后的精准复量。
    refreshLineage();
  }

  /** 聚焦按钮反映当前聚焦对象：只有本人那张是按下态（并提示「取消聚焦」）。 */
  function syncFocusButtons() {
    eachUnit(function (unit) {
      var button = unit.querySelector('.card-focus');
      if (!button) return;
      var on = !!focus && unit.getAttribute('data-id') === focus.id;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.setAttribute('title', on ? '取消血缘聚焦' : '血缘聚焦');
    });
  }

  function toggleFocus(id) {
    if (focus && focus.id === id) clearFocus();
    else applyFocus(id);
  }

  function openPerson(id, event) {
    if (panelController) panelController.open(id, event);
  }

  /* ─── 交互绑定 ─── */

  function bindInteractions() {
    if (!container) return;

    container.addEventListener('click', function (event) {
      var target = event.target;
      if (!(target instanceof Element)) return;

      var spouse = target.closest('.spouse-name');
      if (spouse) {
        event.stopPropagation();
        var spouseId = spouse.getAttribute('data-spouse-id');
        if (spouseId) openPerson(spouseId, event);
        return;
      }

      // 右上角「系」钮是唯一聚焦入口（单击卡片不再兼做聚焦）。
      var focusButton = target.closest('.card-focus');
      if (focusButton) {
        event.stopPropagation();
        var focusId = focusButton.getAttribute('data-focus');
        if (focusId) toggleFocus(focusId);
        return;
      }

      var unit = target.closest('.family-unit');
      if (!unit) return;
      var id = unit.getAttribute('data-id');
      // 带上事件：抽屉据此区分「打开它的这一下」与「随后点到外部」。
      if (id) openPerson(id, event);
    });

    // 点击空白退出聚焦；卡片 / 聚焦条 / 跳转栏 / 抽屉内部的点击不算空白。
    document.addEventListener('click', function (event) {
      if (!focus) return;
      var target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.family-unit, #lineage-focus-bar, #generation-jump, #density-toggle, #zoom-controls, #detail-panel')) return;
      clearFocus();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      // 抽屉 / Action Sheet 开着时 Esc 归它关（person-panel 自己监听），不要顺带清聚焦。
      if (document.body && document.body.classList.contains('panel-open')) return;
      if (focus) clearFocus();
    });

    window.addEventListener('resize', function () {
      // 视口宽度变了：书眉高度、默认密度、显式占位尺寸与连线都要跟着重算。
      syncTopbarHeight();
      if (!densityPinned) applyDensity(defaultDensity(), { silent: true });
      syncStage();
      if (focus) refreshLineage();
      syncGenJumpActive();
    });

    // 横向滚动画布时卡片矩形跟着变，但视口坐标 + scrollLeft 已自洽；滚动只需重绘
    // 一次以应对横向滚动条出现/消失导致的画布尺寸微调。
    if (container) {
      container.addEventListener('scroll', function () {
        if (focus) scheduleRedraw();
        syncGenJumpActive();
      });
    }
  }

  function bindFocusBar() {
    var openButton = document.getElementById('lineage-focus-open');
    var clearButton = document.getElementById('lineage-focus-clear');
    if (openButton) {
      openButton.addEventListener('click', function (event) {
        if (focus) openPerson(focus.id, event);
      });
    }
    if (clearButton) {
      clearButton.addEventListener('click', function () {
        clearFocus();
      });
    }
  }

  function bindSearch() {
    var input = document.getElementById('search-input');
    if (!input) return;
    input.addEventListener('input', function () {
      var query = String(input.value || '').trim().toLowerCase();
      clearFocus();
      eachUnit(function (unit) {
        var haystack = unit.getAttribute('data-search') || '';
        unit.style.display = !query || haystack.indexOf(query) !== -1 ? '' : 'none';
      });
      if (!container) return;
      var groups = container.querySelectorAll('.sibling-group');
      for (var i = 0; i < groups.length; i++) {
        var visible = false;
        var units = groups[i].querySelectorAll('.family-unit');
        for (var j = 0; j < units.length; j++) {
          if (units[j].style.display !== 'none') { visible = true; break; }
        }
        groups[i].style.display = visible ? '' : 'none';
      }
      var sections = container.querySelectorAll('.gen-section');
      for (var k = 0; k < sections.length; k++) {
        var any = false;
        var members = sections[k].querySelectorAll('.family-unit');
        for (var m = 0; m < members.length; m++) {
          if (members[m].style.display !== 'none') { any = true; break; }
        }
        sections[k].style.display = any ? '' : 'none';
      }
      // 隐藏掉的世代不再占位：外层包装要跟着收紧，否则底部留一段空白滚动区。
      syncStage();
    });
  }

  function bindGenerationJump() {
    var nav = document.getElementById('generation-jump');
    if (!nav || !container) return;
    nav.addEventListener('click', function (event) {
      var target = event.target;
      if (!(target instanceof Element)) return;
      var button = target.closest('.gen-jump');
      if (!button) return;
      var number = button.getAttribute('data-generation');
      if (!number) return;
      var section = container.querySelector('.gen-section[data-generation="' + number + '"]');
      // offsetTop 相对画布（.gen-main 是定位祖先），纵向滚动即可，横向不归跳转管。
      if (section) container.scrollTop = section.offsetTop - 12;
      // 点击即时高亮（末一世贴不到顶时，不能等滚动结果反推）。
      setActiveGeneration(number);
    });
  }

  /** 唯一写 `is-active` 的地方：跳转点击与滚动自动高亮共用同一套 DOM 写入。 */
  function setActiveGeneration(number) {
    var nav = document.getElementById('generation-jump');
    if (!nav) return;
    if (number === activeGeneration) return;
    activeGeneration = number;
    var buttons = nav.querySelectorAll('.gen-jump');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('is-active', buttons[i].getAttribute('data-generation') === number);
    }
  }

  /**
   * 滚动时自动高亮当前世：窄屏跳转栏是单行横滑，不高亮就不知道滚到了哪一世。
   * 用 scrollTop + offsetTop 判定（滚动容器就是自己这一层，不依赖 IntersectionObserver）。
   */
  function syncGenJumpActive() {
    if (!container) return;
    var sections = container.querySelectorAll('.gen-section');
    if (!sections.length) return;
    var probe = container.scrollTop + 32;
    var current = sections[0];
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].offsetTop <= probe) current = sections[i];
    }
    setActiveGeneration(current.getAttribute('data-generation') || '');
  }

  /* ─── 启动 ─── */

  /** 量出书眉真实高度写回 `--sa-topbar-h`：桌面抽屉据此只占书眉以下的可视区。 */
  function syncTopbarHeight() {
    if (!mainEl) return;
    var topbar = document.querySelector('.app-topbar');
    var height = topbar ? topbar.offsetHeight || 0 : 0;
    mainEl.style.setProperty('--sa-topbar-h', height + 'px');
  }

  // 给测试与调试用的纯函数面：不依赖当前聚焦状态就能验算坐标与路径。
  window.GenealogyLineage = {
    curvePath: curvePath,
    buildModel: buildModel,
    traceAncestors: function (id) { return traceAncestors(id); },
    traceDescendants: function (id) { return traceDescendants(id); },
    childEntriesOf: function (id) { return childEntriesOf(id); },
    getFocus: function () { return focus; },
    getDensity: function () { return density; },
    getZoom: function () { return zoom; },
    /** 手动切换密度（不依赖按钮）；返回切换后的密度。 */
    setDensity: function (next) {
      applyDensity(next);
      return density;
    },
    /** 手动设置缩放（不依赖按钮）并重绘连线；返回生效后的比例。 */
    setZoom: function (next) {
      applyZoom(next);
      return zoom;
    },
    /** 总览比例（不应用，供调用方 / 测试验算）。 */
    fitZoom: function () { return fitZoom(); },
  };

  function boot() {
    if (!mainEl) return;
    if (!fd || !fd.allPersons || !fd.allPersons.length) {
      mainEl.setAttribute('data-state', 'empty');
      return;
    }
    mainEl.setAttribute('data-state', 'normal');
    try {
      // 先把书眉高度量出来，抽屉尺寸不依赖后续渲染。
      syncTopbarHeight();
      var panel = document.getElementById('detail-panel');
      panelController = PersonPanel.mount({
        panel: panel,
        readGraph: function () {
          return {
            persons: (fd && fd.allPersons) || [],
            relationships: (fd && fd.allRelationships) || [],
            // 世名 / 字辈只在抽屉的世次行里用；缺了它抽屉回退成「第N世」。
            generations: (fd && fd.generations) || [],
          };
        },
      });
      renderGenerationView();
      bindFocusBar();
      bindSearch();
      bindGenerationJump();
      bindDensityToggle();
      bindZoom();
      syncGenJumpActive();
      // 字体落地后卡片宽度会变，重测一次保证连线贴边。
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(function () {
          syncTopbarHeight();
          scheduleRedraw();
        }).catch(function () { /* 字体信息不可用就算了 */ });
      }
    } catch (error) {
      mainEl.setAttribute('data-state', 'error');
      var message = document.getElementById('error-message');
      if (message) message.textContent = error.message || '未知错误';
      if (window.console && console.error) console.error('generation view error:', error);
    }
  }

  // 立即渲染：不再人为等 600ms（字体就绪后只重绘连线，不阻塞首屏）。
  boot();
})();
