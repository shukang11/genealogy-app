/**
 * Validation Report Page — run validation and display results grouped by level.
 *
 * Exports renderValidation() which returns a complete HTML page.
 * Fetches project info on load and provides a "Run Validation" button.
 * Results are color-coded: errors (red), warnings (amber), info (blue).
 */

// ══════════════════════════════════════════════════════════════════════
//  Design Tokens (consistent with dashboard.tsx / persons.tsx)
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
    --color-success-bg: #e8f5e9;
    --color-error: #d32f2f;
    --color-error-bg: #ffebee;
    --color-warning: #f57f17;
    --color-warning-bg: #fff8e1;
    --color-info: #1976d2;
    --color-info-bg: #e3f2fd;
    --color-border: #e0e0e0;
    --color-border-light: #eeeeee;
    --radius-sm: 6px;
    --radius-md: 8px;
    --radius-lg: 12px;
    --space-xs: 0.25rem;
    --space-sm: 0.5rem;
    --space-md: 0.75rem;
    --space-lg: 1.25rem;
    --space-xl: 1.5rem;
    --space-2xl: 2rem;
    --space-3xl: 2.5rem;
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

  h1 {
    font-size: 1.85rem; font-weight: 700;
    color: var(--color-primary); margin-bottom: var(--space-lg);
  }

  /* ── Controls ───────────────────────────────── */
  .controls {
    display: flex; align-items: center; gap: var(--space-lg);
    margin-bottom: var(--space-2xl); flex-wrap: wrap;
  }
  .btn-validate {
    display: inline-flex; align-items: center; gap: var(--space-sm);
    padding: var(--space-md) var(--space-xl);
    background: var(--color-accent); color: #ffffff;
    border: none; border-radius: var(--radius-md);
    font-family: inherit; font-size: 0.95rem; font-weight: 600;
    cursor: pointer; transition: all var(--transition);
    box-shadow: var(--shadow-sm);
  }
  .btn-validate:hover:not(:disabled) {
    background: var(--color-accent-hover);
    box-shadow: var(--shadow-md);
    transform: translateY(-1px);
  }
  .btn-validate:disabled {
    opacity: 0.6; cursor: not-allowed;
  }
  .btn-validate .spinner-small {
    display: inline-block; width: 1rem; height: 1rem;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: #fff; border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* ── Summary Bar ────────────────────────────── */
  .summary-bar {
    display: flex; gap: var(--space-lg);
    padding: var(--space-lg) var(--space-xl);
    background: var(--color-surface);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    margin-bottom: var(--space-2xl);
    flex-wrap: wrap;
  }
  .summary-item {
    display: flex; align-items: center; gap: var(--space-sm);
    font-weight: 600; font-size: 0.95rem;
  }
  .summary-badge {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 1.6rem; height: 1.6rem; border-radius: 50%;
    font-size: 0.8rem; font-weight: 700; color: #fff;
  }
  .summary-badge.error { background: var(--color-error); }
  .summary-badge.warning { background: var(--color-warning); }
  .summary-badge.info { background: var(--color-info); }

  /* ── Results ────────────────────────────────── */
  .level-section { margin-bottom: var(--space-2xl); }

  .level-header {
    display: flex; align-items: center; gap: var(--space-md);
    margin-bottom: var(--space-lg);
  }
  .level-label {
    font-size: 1.1rem; font-weight: 700; color: var(--color-primary);
  }
  .level-count {
    font-size: 0.85rem; padding: 2px var(--space-md);
    border-radius: var(--radius-sm); font-weight: 600;
  }
  .level-count.error { background: var(--color-error-bg); color: var(--color-error); }
  .level-count.warning { background: var(--color-warning-bg); color: var(--color-warning); }
  .level-count.info { background: var(--color-info-bg); color: var(--color-info); }

  .result-item {
    display: flex; align-items: flex-start; gap: var(--space-md);
    padding: var(--space-lg); margin-bottom: var(--space-sm);
    border-radius: var(--radius-md); border: 1px solid var(--color-border-light);
    background: var(--color-surface);
    transition: background var(--transition);
  }
  .result-item:hover { background: #fafafa; }

  .result-indicator {
    flex-shrink: 0; width: 0.6rem; height: 0.6rem;
    border-radius: 50%; margin-top: 0.4rem;
  }
  .result-indicator.error { background: var(--color-error); }
  .result-indicator.warning { background: var(--color-warning); }
  .result-indicator.info { background: var(--color-info); }

  .result-content { flex: 1; min-width: 0; }
  .result-message {
    font-size: 0.95rem; color: var(--color-text);
    word-break: break-word;
  }
  .result-path {
    font-size: 0.8rem; color: var(--color-text-light);
    font-family: monospace; margin-top: var(--space-xs);
  }

  .result-empty {
    text-align: center; padding: var(--space-lg);
    color: var(--color-text-light); font-size: 0.9rem;
    background: var(--color-surface); border-radius: var(--radius-md);
    border: 1px dashed var(--color-border);
  }

  /* ── States ─────────────────────────────────── */
  .state-initial {
    text-align: center; padding: var(--space-3xl);
    background: var(--color-surface); border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
  }
  .state-initial .icon-large { font-size: 3rem; margin-bottom: var(--space-lg); opacity: 0.7; }
  .state-initial p { color: var(--color-text-secondary); font-size: 1rem; }

  .state-success {
    text-align: center; padding: var(--space-3xl);
    background: var(--color-success-bg); border-radius: var(--radius-lg);
  }
  .state-success .icon-large { font-size: 3rem; margin-bottom: var(--space-lg); }
  .state-success h2 { color: var(--color-success); font-size: 1.3rem; }
  .state-success p { color: var(--color-text-secondary); margin-top: var(--space-sm); }

  .state-error-msg {
    padding: var(--space-xl); background: var(--color-error-bg);
    border-radius: var(--radius-md); color: var(--color-error);
    font-weight: 500; text-align: center;
  }

  .spinner-wrap {
    text-align: center; padding: var(--space-3xl);
  }
  .spinner {
    display: inline-block; width: 2.5rem; height: 2.5rem;
    border: 3px solid var(--color-border);
    border-top-color: var(--color-accent);
    border-radius: 50%; animation: spin 0.6s linear infinite;
    margin-bottom: var(--space-lg);
  }

  /* ── Project Stats ──────────────────────────── */
  .project-stats {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: var(--space-md); margin-bottom: var(--space-2xl);
  }
  .ps-card {
    background: var(--color-surface); border-radius: var(--radius-md);
    padding: var(--space-lg); text-align: center; box-shadow: var(--shadow-sm);
  }
  .ps-value {
    font-size: 1.5rem; font-weight: 700; color: var(--color-primary);
  }
  .ps-label {
    font-size: 0.8rem; color: var(--color-text-secondary); margin-top: var(--space-xs);
  }
</style>
`;

const NAV = `
<nav class="nav">
  <a href="/">Dashboard</a>
  <a href="/family-tree">Family Tree</a>
  <a href="/persons">Persons</a>
  <a href="/editor">Editor</a>
  <a href="/validation" class="active">Validation</a>
</nav>
`;

// ══════════════════════════════════════════════════════════════════════
//  Main render function
// ══════════════════════════════════════════════════════════════════════

export function renderValidation(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Validation — Genealogy</title>
  ${CSS}
</head>
<body>
  ${NAV}
  <div id="validation-root">
    <div class="main">
      <h1>Validation Report</h1>
      <div class="state-initial">
        <div class="icon-large">📋</div>
        <p>Run validation to check project data integrity at all three levels.</p>
        <button class="btn-validate" style="margin-top:1.5rem;" onclick="runValidation()">
          ▶ Run Validation
        </button>
      </div>
    </div>
  </div>

  <script>
    const root = document.getElementById('validation-root');

    async function runValidation() {
      // Show loading
      root.innerHTML = '<div class="main"><h1>Validation Report</h1><div class="spinner-wrap"><div class="spinner"></div><p style="color:var(--color-text-secondary);">Running validation checks...</p></div></div>';

      try {
        const res = await fetch('/api/validate', { method: 'POST' });
        const data = await res.json();

        if (!res.ok) {
          root.innerHTML = '<div class="main"><h1>Validation Report</h1><div class="state-error-msg">Server error: ' + res.status + '</div></div>';
          return;
        }

        if (data.valid && (!data.results || data.results.length === 0)) {
          renderPass(data);
        } else {
          renderResults(data);
        }
      } catch (err) {
        root.innerHTML = '<div class="main"><h1>Validation Report</h1><div class="state-error-msg">Failed to run validation: ' + esc(err.message) + '</div><button class="btn-validate" style="margin-top:1.5rem;" onclick="runValidation()">Retry</button></div>';
        console.error('[Validation]', err);
      }
    }

    function renderPass(data) {
      let html = '<div class="main"><h1>Validation Report</h1>';
      html += '<div class="state-success">';
      html += '<div class="icon-large">✅</div>';
      html += '<h2>No issues found!</h2>';
      html += '<p>All validation checks passed successfully.</p>';
      html += '</div>';

      if (data.summary) {
        html += '<div class="project-stats" style="margin-top:2rem;">';
        html += '<div class="ps-card"><div class="ps-value">' + data.summary.persons + '</div><div class="ps-label">Persons</div></div>';
        html += '<div class="ps-card"><div class="ps-value">' + data.summary.generations + '</div><div class="ps-label">Generations</div></div>';
        html += '<div class="ps-card"><div class="ps-value">' + data.summary.relationships + '</div><div class="ps-label">Relationships</div></div>';
        html += '</div>';
      }

      html += '<button class="btn-validate" style="margin-top:1.5rem;" onclick="runValidation()">Re-run Validation</button>';
      html += '</div>';
      root.innerHTML = html;
    }

    function renderResults(data) {
      const results = data.results || [];
      const errors = results.filter(r => r.type === 'error');
      const warnings = results.filter(r => r.type === 'warning');
      const infos = results.filter(r => r.type === 'info');

      // Group by level
      const byLevel = {};
      for (const r of results) {
        const lvl = r.level || 1;
        if (!byLevel[lvl]) byLevel[lvl] = [];
        byLevel[lvl].push(r);
      }

      let html = '<div class="main"><h1>Validation Report</h1>';

      // Summary bar
      html += '<div class="summary-bar">';
      html += '<div class="summary-item"><span class="summary-badge error">' + errors.length + '</span> Errors</div>';
      html += '<div class="summary-item"><span class="summary-badge warning">' + warnings.length + '</span> Warnings</div>';
      html += '<div class="summary-item"><span class="summary-badge info">' + infos.length + '</span> Info</div>';
      if (errors.length > 0) {
        html += '<div class="summary-item" style="color:var(--color-error);margin-left:auto;">⚠ Validation failed</div>';
      } else if (warnings.length > 0) {
        html += '<div class="summary-item" style="color:var(--color-warning);margin-left:auto;">⚠ Warnings present</div>';
      } else {
        html += '<div class="summary-item" style="color:var(--color-success);margin-left:auto;">All checks passed</div>';
      }
      html += '</div>';

      // Results by level (L1, L2, L3)
      const levels = Object.keys(byLevel).sort((a, b) => Number(a) - Number(b));
      const levelNames = { 1: 'Level 1 — Project Structure', 2: 'Level 2 — Data Integrity', 3: 'Level 3 — Relationship Consistency' };

      for (const lvl of levels) {
        const items = byLevel[lvl];
        const levelErr = items.filter(r => r.type === 'error').length;
        const levelWarn = items.filter(r => r.type === 'warning').length;
        const levelInfo = items.filter(r => r.type === 'info').length;

        html += '<div class="level-section">';
        html += '<div class="level-header">';
        html += '<span class="level-label">' + (levelNames[lvl] || ('Level ' + lvl)) + '</span>';
        if (levelErr > 0) html += '<span class="level-count error">' + levelErr + ' error' + (levelErr !== 1 ? 's' : '') + '</span>';
        if (levelWarn > 0) html += '<span class="level-count warning">' + levelWarn + ' warning' + (levelWarn !== 1 ? 's' : '') + '</span>';
        if (levelInfo > 0) html += '<span class="level-count info">' + levelInfo + ' info</span>';
        html += '</div>';

        for (const r of items) {
          html += '<div class="result-item">';
          html += '<div class="result-indicator ' + r.type + '"></div>';
          html += '<div class="result-content">';
          html += '<div class="result-message">' + esc(r.message) + '</div>';
          if (r.path) html += '<div class="result-path">' + esc(r.path) + '</div>';
          html += '</div>';
          html += '</div>';
        }

        html += '</div>';
      }

      html += '<button class="btn-validate" style="margin-top:0.5rem;" onclick="runValidation()">Re-run Validation</button>';
      html += '</div>';
      root.innerHTML = html;
    }

    function esc(s) {
      if (!s) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  </script>
</body>
</html>`;
}
