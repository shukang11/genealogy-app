/**
 * Dashboard Page — project overview with stats and quick actions.
 *
 * Exports renderDashboard() which returns a complete HTML page.
 * The page fetches /api/project client-side and renders stats cards
 * plus quick-action buttons.
 */

// ══════════════════════════════════════════════════════════════════════
//  Design Tokens (mirrors existing inline styles from server.tsx)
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
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  body {
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI',
                 'Noto Sans SC', sans-serif;
    color: var(--color-text);
    background: var(--color-bg);
    line-height: 1.6;
    min-height: 100vh;
  }

  /* ── Nav ──────────────────────────────────────── */
  .nav {
    display: flex;
    gap: var(--space-xl);
    padding: var(--space-md) var(--space-xl);
    background: var(--color-primary);
    position: sticky;
    top: 0;
    z-index: 100;
  }
  .nav a {
    color: #e0e0e0;
    text-decoration: none;
    font-weight: 600;
    font-size: 0.95rem;
    transition: color var(--transition);
  }
  .nav a:hover { color: #ffffff; }
  .nav a.active { color: #ffffff; border-bottom: 2px solid #ffffff; padding-bottom: 2px; }

  /* ── Layout ──────────────────────────────────── */
  .main {
    max-width: 960px;
    margin: 0 auto;
    padding: var(--space-2xl) var(--space-xl);
  }

  /* ── Welcome ─────────────────────────────────── */
  .welcome {
    margin-bottom: var(--space-2xl);
  }
  .welcome h1 {
    font-size: 1.85rem;
    font-weight: 700;
    color: var(--color-primary);
    margin-bottom: var(--space-sm);
  }
  .welcome p {
    color: var(--color-text-secondary);
    font-size: 1.05rem;
    max-width: 600px;
  }

  /* ── Stats Grid ──────────────────────────────── */
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: var(--space-lg);
    margin-bottom: var(--space-2xl);
  }
  .stat-card {
    background: var(--color-surface);
    border-radius: var(--radius-md);
    padding: var(--space-xl);
    box-shadow: var(--shadow-sm);
    text-align: center;
    transition: transform var(--transition), box-shadow var(--transition);
  }
  .stat-card:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
  }
  .stat-card .stat-icon {
    font-size: 1.5rem;
    margin-bottom: var(--space-sm);
    opacity: 0.8;
  }
  .stat-card .stat-value {
    font-size: 2.25rem;
    font-weight: 700;
    color: var(--color-primary);
    line-height: 1.1;
  }
  .stat-card .stat-label {
    color: var(--color-text-secondary);
    margin-top: var(--space-xs);
    font-size: 0.9rem;
  }

  /* ── Actions ─────────────────────────────────── */
  .section-title {
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--color-primary);
    margin-bottom: var(--space-lg);
  }
  .actions-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--space-md);
  }
  .action-btn {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-lg);
    cursor: pointer;
    font-family: inherit;
    font-size: 0.95rem;
    font-weight: 500;
    color: var(--color-text);
    text-decoration: none;
    transition: all var(--transition);
    box-shadow: var(--shadow-sm);
  }
  .action-btn:hover {
    background: var(--color-primary-light);
    border-color: var(--color-accent);
    color: var(--color-accent);
    transform: translateY(-1px);
    box-shadow: var(--shadow-md);
  }
  .action-btn .btn-icon {
    font-size: 1.3rem;
    flex-shrink: 0;
    width: 2rem;
    text-align: center;
  }

  /* ── Loading / Error / Empty ────────────────── */
  .state-message {
    text-align: center;
    padding: var(--space-3xl);
    color: var(--color-text-secondary);
  }
  .state-message.error {
    color: var(--color-error);
    background: var(--color-error-bg);
    border-radius: var(--radius-md);
  }
  .spinner {
    display: inline-block;
    width: 2rem;
    height: 2rem;
    border: 3px solid var(--color-border);
    border-top-color: var(--color-accent);
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
    margin-bottom: var(--space-md);
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* ── Skeleton ────────────────────────────────── */
  .skeleton {
    background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
    background-size: 200% 100%;
    animation: shimmer 1.5s infinite;
    border-radius: var(--radius-sm);
  }
  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  .skeleton-text { height: 1rem; margin-bottom: var(--space-sm); }
  .skeleton-title { height: 1.85rem; width: 60%; margin-bottom: var(--space-sm); }
  .skeleton-stat { height: 6rem; }
</style>
`;

const NAV = `
<nav class="nav">
  <a href="/" class="active">Dashboard</a>
  <a href="/family-tree">Family Tree</a>
  <a href="/persons">Persons</a>
  <a href="/editor">Editor</a>
  <a href="/validation">Validation</a>
</nav>
`;

const SKELETON = `
<div class="main">
  <div class="welcome">
    <div class="skeleton skeleton-title"></div>
    <div class="skeleton skeleton-text" style="width:80%;"></div>
  </div>
  <div class="stats-grid">
    <div class="skeleton skeleton-stat"></div>
    <div class="skeleton skeleton-stat"></div>
    <div class="skeleton skeleton-stat"></div>
  </div>
</div>
`;

const ERROR_STATE = `
<div class="main">
  <div class="state-message error">
    <p style="font-weight:600; font-size:1.1rem;">Failed to load project data</p>
    <p style="margin-top:0.5rem;">Please ensure the server has a project loaded.</p>
  </div>
</div>
`;

// ══════════════════════════════════════════════════════════════════════
//  Main render function
// ══════════════════════════════════════════════════════════════════════

export function renderDashboard(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Dashboard — Genealogy</title>
  ${CSS}
</head>
<body>
  ${NAV}
  <div id="dashboard-root">
    ${SKELETON}
  </div>
  <script>
    (async function () {
      const root = document.getElementById('dashboard-root');

      function renderContent(html) {
        root.innerHTML = '<div class="main">' + html + '</div>';
      }

      try {
        const res = await fetch('/api/project');
        if (!res.ok) throw new Error('Server returned ' + res.status);

        const data = await res.json();

        if (data.error) throw new Error(data.error);

        renderContent(\`
          <div class="welcome">
            <h1>\${esc(data.name)}</h1>
            <p>\${esc(data.description || 'No description')}</p>
          </div>

          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-icon">👤</div>
              <div class="stat-value">\${data.persons}</div>
              <div class="stat-label">Persons</div>
            </div>
            <div class="stat-card">
              <div class="stat-icon">📚</div>
              <div class="stat-value">\${data.generations}</div>
              <div class="stat-label">Generations</div>
            </div>
            <div class="stat-card">
              <div class="stat-icon">🔗</div>
              <div class="stat-value">\${data.relationships}</div>
              <div class="stat-label">Relationships</div>
            </div>
          </div>

          <h2 class="section-title">Quick Actions</h2>
          <div class="actions-grid">
            <a href="/family-tree" class="action-btn">
              <span class="btn-icon">🌳</span>
              <span>View Family Tree</span>
            </a>
            <a href="/persons" class="action-btn">
              <span class="btn-icon">👥</span>
              <span>Browse Persons</span>
            </a>
            <button class="action-btn" id="btn-validate" onclick="location.href='/validation'">
              <span class="btn-icon">✅</span>
              <span>Validate</span>
            </button>
            <button class="action-btn" id="btn-generate" onclick="handleGenerate()">
              <span class="btn-icon">📄</span>
              <span>Generate</span>
            </button>
          </div>
        \`);
      } catch (err) {
        root.innerHTML = \`${ERROR_STATE}\`;
        console.error('[Dashboard]', err);
      }

      function esc(s) {
        if (!s) return '';
        return String(s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }
    })();

    // Separate generate handler (POST)
    async function handleGenerate() {
      const btn = document.getElementById('btn-generate');
      if (btn) { btn.disabled = true; btn.innerHTML = '<span class="btn-icon">⏳</span><span>Generating...</span>'; }

      try {
        const res = await fetch('/api/generate', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          alert('Generated successfully!');
        } else {
          alert('Generate failed: ' + (data.error || 'Unknown error'));
        }
      } catch (err) {
        alert('Generate failed: ' + err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<span class="btn-icon">📄</span><span>Generate</span>'; }
      }
    }
  </script>
</body>
</html>`;
}
