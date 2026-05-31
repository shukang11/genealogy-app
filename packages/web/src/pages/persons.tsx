/**
 * Persons Browser Page — generation-collapsible accordion with search.
 *
 * Exports renderPersons() which returns a complete HTML page.
 * Fetches all persons and generations from API, groups by generation
 * with collapsible sections, search/filter, and expandable person details.
 */

// ══════════════════════════════════════════════════════════════════════
//  Design Tokens (consistent with dashboard.tsx)
// ══════════════════════════════════════════════════════════════════════

const CSS = /* css */ `
<style>
  :root {
    --color-bg: #f5f5f5;
    --color-surface: #ffffff;
    --color-primary: #1a1a2e;
    --color-primary-light: rgba(26, 26, 46, 0.08);
    --color-text: #333333;
    --color-text-secondary: #666666;
    --color-text-light: #999999;
    --color-accent: #4a6fa5;
    --color-accent-hover: #3a5a8a;
    --color-success: #2e7d32;
    --color-error: #d32f2f;
    --color-error-bg: #ffebee;
    --color-warning: #f57f17;
    --color-info: #1976d2;
    --color-info-bg: #e3f2fd;
    --color-border: #e0e0e0;
    --color-border-light: #eeeeee;
    --color-male: #42a5f5;
    --color-female: #ec407a;
    --radius-sm: 6px;
    --radius-md: 8px;
    --radius-lg: 12px;
    --space-xs: 0.25rem;
    --space-sm: 0.5rem;
    --space-md: 0.75rem;
    --space-lg: 1.25rem;
    --space-xl: 1.5rem;
    --space-2xl: 2rem;
    --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.08);
    --shadow-md: 0 2px 8px rgba(0, 0, 0, 0.1);
    --transition: 150ms ease;
  }

  *, *::before, *::after {
    box-sizing: border-box; margin: 0; padding: 0;
  }

  body {
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI',
                 'Noto Sans SC', sans-serif;
    color: var(--color-text);
    background: var(--color-bg);
    line-height: 1.6;
    min-height: 100vh;
  }

  .nav {
    display: flex; gap: var(--space-xl);
    padding: var(--space-md) var(--space-xl);
    background: var(--color-primary);
    position: sticky; top: 0; z-index: 100;
  }
  .nav a {
    color: #e0e0e0; text-decoration: none;
    font-weight: 600; font-size: 0.95rem;
    transition: color var(--transition);
  }
  .nav a:hover { color: #ffffff; }
  .nav a.active { color: #ffffff; border-bottom: 2px solid #ffffff; padding-bottom: 2px; }

  .main {
    max-width: 960px; margin: 0 auto;
    padding: var(--space-2xl) var(--space-xl);
  }

  .page-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: var(--space-2xl);
    gap: var(--space-lg);
    flex-wrap: wrap;
  }
  .page-header h1 {
    font-size: 1.85rem; font-weight: 700; color: var(--color-primary);
  }
  .page-header .count {
    color: var(--color-text-secondary); font-size: 0.95rem;
  }

  /* ── Search ─────────────────────────────────── */
  .search-wrap {
    position: relative; flex: 1; min-width: 200px; max-width: 360px;
  }
  .search-input {
    width: 100%; padding: var(--space-md) var(--space-lg);
    padding-left: 2.5rem; border: 1px solid var(--color-border);
    border-radius: var(--radius-md); font-size: 0.95rem;
    font-family: inherit; outline: none; transition: border-color var(--transition);
    background: var(--color-surface);
  }
  .search-input:focus { border-color: var(--color-accent); box-shadow: 0 0 0 3px var(--color-primary-light); }
  .search-icon {
    position: absolute; left: var(--space-md); top: 50%;
    transform: translateY(-50%); font-size: 1rem; color: var(--color-text-light);
    pointer-events: none;
  }

  /* ── Generation Accordion ───────────────────── */
  .gen-section { margin-bottom: var(--space-xl); }
  .gen-header {
    display: flex; align-items: center; gap: var(--space-md);
    padding: var(--space-lg) var(--space-xl);
    background: var(--color-primary);
    color: #ffffff; border-radius: var(--radius-md);
    cursor: pointer; user-select: none;
    transition: background var(--transition);
  }
  .gen-header:hover { background: #2a2a3e; }
  .gen-header .gen-number {
    font-size: 1.1rem; font-weight: 700; white-space: nowrap;
  }
  .gen-header .gen-name {
    font-size: 1.1rem; font-weight: 600;
  }
  .gen-header .gen-meta {
    margin-left: auto; font-size: 0.85rem;
    opacity: 0.7; white-space: nowrap;
  }
  .gen-header .gen-chevron {
    font-size: 0.85rem; transition: transform 0.2s;
  }
  .gen-section.open .gen-chevron { transform: rotate(90deg); }

  .gen-body {
    display: none; padding: var(--space-lg) 0;
    border: 1px solid var(--color-border);
    border-top: none; border-radius: 0 0 var(--radius-md) var(--radius-md);
    background: var(--color-surface);
  }
  .gen-section.open .gen-body { display: block; }

  .gen-empty {
    text-align: center; padding: var(--space-2xl);
    color: var(--color-text-light); font-size: 0.95rem;
  }

  /* ── Person Card ────────────────────────────── */
  .person-card {
    display: flex; align-items: flex-start; gap: var(--space-lg);
    padding: var(--space-lg) var(--space-xl);
    border-bottom: 1px solid var(--color-border-light);
    cursor: pointer; transition: background var(--transition);
  }
  .person-card:last-child { border-bottom: none; }
  .person-card:hover { background: var(--color-primary-light); }

  .person-avatar {
    width: 2.75rem; height: 2.75rem; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 1.2rem; flex-shrink: 0; font-weight: 600; color: #fff;
  }
  .person-avatar.male { background: var(--color-male); }
  .person-avatar.female { background: var(--color-female); }
  .person-avatar.unknown { background: var(--color-text-light); }

  .person-info { flex: 1; min-width: 0; }
  .person-name {
    font-weight: 600; font-size: 1rem; color: var(--color-primary);
    margin-bottom: var(--space-xs);
  }
  .person-meta {
    font-size: 0.85rem; color: var(--color-text-secondary);
  }
  .person-story {
    font-size: 0.85rem; color: var(--color-text-light);
    margin-top: var(--space-xs);
    overflow: hidden; display: -webkit-box;
    -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    line-height: 1.5;
  }

  /* ── Person Detail Panel ────────────────────── */
  .detail-backdrop {
    display: none; position: fixed; inset: 0;
    background: rgba(0, 0, 0, 0.4); z-index: 200;
    align-items: center; justify-content: center;
  }
  .detail-backdrop.open { display: flex; }

  .detail-panel {
    background: var(--color-surface); border-radius: var(--radius-lg);
    max-width: 600px; width: 90%; max-height: 85vh;
    overflow-y: auto; box-shadow: 0 8px 32px rgba(0,0,0,0.2);
    animation: slideUp 0.2s ease;
  }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .detail-header {
    display: flex; align-items: center; gap: var(--space-lg);
    padding: var(--space-xl); border-bottom: 1px solid var(--color-border-light);
  }
  .detail-avatar {
    width: 3.5rem; height: 3.5rem; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 1.5rem; flex-shrink: 0; color: #fff; font-weight: 600;
  }
  .detail-avatar.male { background: var(--color-male); }
  .detail-avatar.female { background: var(--color-female); }
  .detail-avatar.unknown { background: var(--color-text-light); }

  .detail-title h2 {
    font-size: 1.3rem; color: var(--color-primary);
  }
  .detail-title .detail-id {
    font-size: 0.8rem; color: var(--color-text-light);
    font-family: monospace;
  }

  .detail-close {
    margin-left: auto; background: none; border: none;
    font-size: 1.5rem; cursor: pointer; color: var(--color-text-light);
    padding: var(--space-xs); line-height: 1;
    border-radius: var(--radius-sm);
    transition: background var(--transition);
  }
  .detail-close:hover { background: var(--color-primary-light); }

  .detail-body { padding: var(--space-xl); }

  .detail-field {
    display: flex; gap: var(--space-md); margin-bottom: var(--space-md);
  }
  .detail-field .field-label {
    font-weight: 600; color: var(--color-text-secondary);
    min-width: 100px; font-size: 0.9rem;
  }
  .detail-field .field-value {
    font-size: 0.95rem; color: var(--color-text);
  }

  .detail-section {
    margin-top: var(--space-xl);
    padding-top: var(--space-lg);
    border-top: 1px solid var(--color-border-light);
  }
  .detail-section h3 {
    font-size: 1.05rem; color: var(--color-primary);
    margin-bottom: var(--space-md);
    font-weight: 600;
  }
  .rel-tag {
    display: inline-flex; align-items: center; gap: var(--space-sm);
    padding: var(--space-xs) var(--space-md);
    background: var(--color-primary-light);
    border-radius: var(--radius-sm);
    font-size: 0.85rem; margin: 0 var(--space-xs) var(--space-sm) 0;
    color: var(--color-primary);
  }

  /* ── State messages ─────────────────────────── */
  .state-message {
    text-align: center; padding: var(--space-3xl);
    color: var(--color-text-secondary);
  }
  .state-message.error {
    color: var(--color-error);
    background: var(--color-error-bg);
    border-radius: var(--radius-md);
  }
  .no-results {
    text-align: center; padding: var(--space-2xl);
    color: var(--color-text-light);
  }
  .spinner {
    display: inline-block; width: 2rem; height: 2rem;
    border: 3px solid var(--color-border);
    border-top-color: var(--color-accent);
    border-radius: 50%; animation: spin 0.6s linear infinite;
    margin-bottom: var(--space-md);
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
`;

const NAV = `
<nav class="nav">
  <a href="/">Dashboard</a>
  <a href="/family-tree">Family Tree</a>
  <a href="/persons" class="active">Persons</a>
  <a href="/editor">Editor</a>
  <a href="/validation">Validation</a>
</nav>
`;

const SKELETON = `
<div class="main">
  <div class="page-header">
    <div><h1>Persons</h1></div>
  </div>
  <div class="state-message">
    <div class="spinner"></div>
    <p>Loading persons...</p>
  </div>
</div>
`;

// ══════════════════════════════════════════════════════════════════════
//  Main render function
// ══════════════════════════════════════════════════════════════════════

export function renderPersons(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Persons — Genealogy</title>
  ${CSS}
</head>
<body>
  ${NAV}
  <div id="persons-root">
    ${SKELETON}
  </div>

  <!-- Detail Modal -->
  <div class="detail-backdrop" id="detail-backdrop" onclick="if(event.target===this)closeDetail()">
    <div class="detail-panel" id="detail-panel"></div>
  </div>

  <script>
    // ═══════════════════════════════════════════════════════════
    //  Data & State
    // ═══════════════════════════════════════════════════════════

    let allPersons = [];
    let generations = [];
    let filterText = '';

    const root = document.getElementById('persons-root');
    const backdrop = document.getElementById('detail-backdrop');
    const detailPanel = document.getElementById('detail-panel');

    // ═══════════════════════════════════════════════════════════
    //  Init
    // ═══════════════════════════════════════════════════════════

    (async function init() {
      try {
        const [genRes, perRes] = await Promise.all([
          fetch('/api/generations'),
          fetch('/api/persons')
        ]);

        if (!genRes.ok || !perRes.ok) throw new Error('Failed to load data');

        generations = await genRes.json();
        allPersons = await perRes.json();

        if (generations.error || allPersons.error) {
          throw new Error(generations.error || allPersons.error);
        }

        render();
      } catch (err) {
        root.innerHTML = '<div class="main"><div class="state-message error">Failed to load persons: ' + esc(err.message) + '</div></div>';
        console.error('[Persons]', err);
      }
    })();

    // ═══════════════════════════════════════════════════════════
    //  Render
    // ═══════════════════════════════════════════════════════════

    function render() {
      const filtered = filterText
        ? allPersons.filter(p => p.name.toLowerCase().includes(filterText.toLowerCase()))
        : allPersons;

      // Group filtered persons by generation number
      const byGen = new Map();
      for (const p of filtered) {
        const m = p.id.match(/^gen(\\d{2})_/);
        const genNum = m ? parseInt(m[1], 10) : 0;
        if (!byGen.has(genNum)) byGen.set(genNum, []);
        byGen.get(genNum).push(p);
      }

      // Sort collections
      const genNums = [...byGen.keys()].sort((a, b) => a - b);

      let html = '<div class="main">';
      html += '<div class="page-header">';
      html += '<div><h1>Persons</h1><span class="count">' + allPersons.length + ' total';
      if (filterText) html += ' · ' + filtered.length + ' matched';
      html += '</span></div>';
      html += '<div class="search-wrap">';
      html += '<span class="search-icon">🔍</span>';
      html += '<input class="search-input" type="text" id="search-input" placeholder="Search by name..." value="' + esc(filterText) + '" oninput="onSearch(this.value)">';
      html += '</div>';
      html += '</div>';

      if (filtered.length === 0) {
        html += '<div class="no-results">';
        html += filterText ? 'No persons match "' + esc(filterText) + '"' : 'No persons found in this project.';
        html += '</div>';
      }

      for (const genNum of genNums) {
        const genMeta = generations.find(g => g.number === genNum);
        const genName = genMeta ? genMeta.name : ('Generation ' + genNum);
        const genChar = genMeta && genMeta.character ? genMeta.character : '';
        const persons = byGen.get(genNum);

        // Determine initial open state (first gen with persons open by default)
        const openClass = genNum === genNums[0] ? ' open' : '';

        html += '<div class="gen-section' + openClass + '">';
        html += '<div class="gen-header" onclick="toggleGen(this)">';
        html += '<span class="gen-number">Gen ' + genNum + '</span>';
        html += '<span class="gen-name">' + esc(genName) + (genChar ? ' — ' + esc(genChar) : '') + '</span>';
        html += '<span class="gen-meta">' + persons.length + ' person' + (persons.length !== 1 ? 's' : '') + '</span>';
        html += '<span class="gen-chevron">▶</span>';
        html += '</div>';
        html += '<div class="gen-body">';
        if (persons.length === 0) {
          html += '<div class="gen-empty">No persons in this generation.</div>';
        } else {
          for (const p of persons) {
            html += renderPersonCard(p);
          }
        }
        html += '</div>';
        html += '</div>';
      }

      html += '</div>';
      root.innerHTML = html;
    }

    function renderPersonCard(p) {
      const genderClass = p.gender === 'male' ? 'male' : (p.gender === 'female' ? 'female' : 'unknown');
      const genderIcon = p.gender === 'male' ? '♂' : (p.gender === 'female' ? '♀' : '?');
      const years = (p.birth_year || p.death_year)
        ? (p.birth_year || '?') + ' — ' + (p.death_year || '?')
        : '';
      const storyExcerpt = p.story
        ? '<div class="person-story">' + esc(p.story.substring(0, 120) + (p.story.length > 120 ? '...' : '')) + '</div>'
        : '';

      return '<div class="person-card" onclick="openDetail(\\'' + escAttr(p.id) + '\\')">' +
        '<div class="person-avatar ' + genderClass + '">' + genderIcon + '</div>' +
        '<div class="person-info">' +
          '<div class="person-name">' + esc(p.name) + '</div>' +
          (years ? '<div class="person-meta">' + esc(years) + '</div>' : '') +
          storyExcerpt +
        '</div>' +
      '</div>';
    }

    // ═══════════════════════════════════════════════════════════
    //  Search
    // ═══════════════════════════════════════════════════════════

    function onSearch(val) {
      filterText = val;
      render();
    }

    // ═══════════════════════════════════════════════════════════
    //  Generation Accordion
    // ═══════════════════════════════════════════════════════════

    function toggleGen(header) {
      const section = header.parentElement;
      section.classList.toggle('open');
    }

    // ═══════════════════════════════════════════════════════════
    //  Person Detail
    // ═══════════════════════════════════════════════════════════

    async function openDetail(personId) {
      // Show loading in detail panel
      backdrop.classList.add('open');
      detailPanel.innerHTML = '<div style="padding:2rem;text-align:center;"><div class="spinner" style="margin:0 auto;"></div><p style="margin-top:1rem;color:var(--color-text-secondary);">Loading...</p></div>';
      document.body.style.overflow = 'hidden';

      try {
        const res = await fetch('/api/persons/' + encodeURIComponent(personId));
        if (!res.ok) throw new Error('Not found');
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        renderDetail(data.person, data.relationships);
      } catch (err) {
        detailPanel.innerHTML = '<div style="padding:2rem;text-align:center;color:var(--color-error);">Failed to load person details.</div>';
        console.error('[Persons detail]', err);
      }
    }

    function closeDetail() {
      backdrop.classList.remove('open');
      document.body.style.overflow = '';
    }

    function renderDetail(person, relationships) {
      const genderClass = person.gender === 'male' ? 'male' : (person.gender === 'female' ? 'female' : 'unknown');
      const genderIcon = person.gender === 'male' ? '♂' : (person.gender === 'female' ? '♀' : '?');

      let html = '<div class="detail-header">';
      html += '<div class="detail-avatar ' + genderClass + '">' + genderIcon + '</div>';
      html += '<div class="detail-title">';
      html += '<h2>' + esc(person.name) + '</h2>';
      html += '<span class="detail-id">' + esc(person.id) + '</span>';
      html += '</div>';
      html += '<button class="detail-close" onclick="closeDetail()">&times;</button>';
      html += '</div>';

      html += '<div class="detail-body">';

      // Basic info
      if (person.gender) {
        html += fieldRow('Gender', person.gender === 'male' ? 'Male' : 'Female', person.gender === 'male' ? 'var(--color-male)' : 'var(--color-female)');
      }
      if (person.birth_year || person.death_year) {
        const years = (person.birth_year || '?') + ' — ' + (person.death_year || '?');
        html += fieldRow('Lifespan', years);
      }
      if (person.courtesy_name) {
        html += fieldRow('Courtesy Name', person.courtesy_name);
      }
      if (person.birth_order) {
        html += fieldRow('Birth Order', String(person.birth_order) + (person.birth_order_text ? ' (' + person.birth_order_text + ')' : ''));
      }
      if (person.story) {
        html += '<div class="detail-field"><span class="field-label">Story</span><span class="field-value">' + esc(person.story) + '</span></div>';
      }

      // Relationships
      if (relationships && relationships.length > 0) {
        html += '<div class="detail-section"><h3>Relationships (' + relationships.length + ')</h3>';
        for (const rel of relationships) {
          html += renderRelTag(rel, person.id);
        }
        html += '</div>';
      }

      html += '</div>';

      detailPanel.innerHTML = html;
    }

    function fieldRow(label, value, valueColor) {
      var style = valueColor ? ' style="color:' + valueColor + ';font-weight:600;"' : '';
      return '<div class="detail-field"><span class="field-label">' + esc(label) + '</span><span class="field-value"' + style + '>' + esc(value) + '</span></div>';
    }

    function renderRelTag(rel, currentId) {
      var label = '';
      var otherName = '';

      switch (rel.type) {
        case 'parent_child':
          if (rel.parent === currentId) {
            label = 'Parent of';
            otherName = getNameById(rel.child);
          } else {
            label = 'Child of';
            otherName = getNameById(rel.parent);
          }
          break;
        case 'spouse':
          if (rel.person1 === currentId) {
            label = 'Spouse';
            otherName = getNameById(rel.person2);
          } else {
            label = 'Spouse';
            otherName = getNameById(rel.person1);
          }
          break;
        case 'sibling':
          if (rel.person1 === currentId) {
            label = 'Sibling';
            otherName = getNameById(rel.person2);
          } else {
            label = 'Sibling';
            otherName = getNameById(rel.person1);
          }
          break;
        case 'adoption':
          if (rel.parent === currentId) {
            label = 'Adoptive Parent of';
            otherName = getNameById(rel.child);
          } else {
            label = 'Adoptive Child of';
            otherName = getNameById(rel.parent);
          }
          break;
        case 'adoption_out':
          if (rel.biological_parent === currentId) {
            label = 'Bio Parent of';
            otherName = getNameById(rel.adoptive_child);
          } else if (rel.adoptive_parent === currentId) {
            label = 'Adoptive Parent of';
            otherName = getNameById(rel.adoptive_child);
          } else {
            label = 'Adopted by';
            otherName = getNameById(rel.adoptive_parent);
          }
          break;
        default:
          label = rel.type;
          otherName = '';
      }

      var display = label + (otherName ? ': ' + otherName : '');
      if (rel.notes) display += ' (' + rel.notes + ')';
      return '<span class="rel-tag">' + esc(display) + '</span>';
    }

    function getNameById(id) {
      if (!id) return 'Unknown';
      var p = allPersons.find(function(x) { return x.id === id; });
      return p ? p.name : id;
    }

    // ═══════════════════════════════════════════════════════════
    //  Keyboard
    // ═══════════════════════════════════════════════════════════

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') closeDetail();
    });

    // ═══════════════════════════════════════════════════════════
    //  Helpers
    // ═══════════════════════════════════════════════════════════

    function esc(s) {
      if (!s) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function escAttr(s) {
      if (!s) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/'/g, '\\'')
        .replace(/"/g, '&quot;');
    }
  </script>
</body>
</html>`;
}
