/** @jsxImportSource hono/jsx */
/**
 * Layout Component — full HTML shell with sidebar for SSR pages (Hono JSX).
 */

import { html } from "hono/html";
import { Sidebar } from "./Sidebar";
import { getProjectPath } from "../lib/state";

export interface LayoutProps {
  title: string;
  currentPage: string;
  activePage?: string;
  extraHead?: string;
  commandBar?: unknown;
  children?: unknown;
}

export function Layout({ title, currentPage, activePage = "", extraHead, commandBar, children }: LayoutProps) {
  const projectLoaded = getProjectPath() != null;
  const titleSuffix = "样例";

  return (
    <>
      {html`<!DOCTYPE html>`}
      <html lang="zh-CN">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>{title} — {titleSuffix}</title>
          <link rel="stylesheet" href="/assets/tokens.css" />
          <link rel="stylesheet" href="/assets/shared.css" />
          <link rel="stylesheet" href="/assets/vendor/fontawesome/css/all.min.css" />
          <RawHtml html={extraHead ?? ""} />
          {projectLoaded && <script src="/assets/telemetry.js"></script>}
          <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📜</text></svg>" />
        </head>
        <body>
          <div class="app">
            {projectLoaded ? <Sidebar currentPage={currentPage} activePage={activePage} /> : null}
            <div class="sidebar-scrim" id="sidebar-scrim" onclick="toggleSidebar(false)"></div>
            <main class={`main main--${currentPage}`} data-state="normal">
              {commandBar ? <header class="command-bar">{commandBar}</header> : null}
              <div class="main-inner">{children}</div>
            </main>
          </div>
          {html`
<script>
  function focusables(root) {
    return Array.prototype.slice.call(
      root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) { return el.offsetParent !== null; });
  }
  function openOverlay() {
    return document.querySelector('.modal-overlay.show, .photo-modal.show, .dialog-overlay');
  }
  function toggleSidebar(open) {
    var sidebar = document.getElementById('sidebar');
    var scrim = document.getElementById('sidebar-scrim');
    var toggle = document.getElementById('menu-toggle');
    if (!sidebar) return;
    var next = typeof open === 'boolean' ? open : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', next);
    if (scrim) scrim.classList.toggle('show', next);
    if (toggle) toggle.setAttribute('aria-expanded', String(next));
    if (next) {
      var first = sidebar.querySelector('a[href], button');
      if (first) first.focus();
    } else if (toggle) {
      toggle.focus();
    }
  }
  window.toggleSidebar = toggleSidebar;
  document.addEventListener('click', function (e) {
    var overlay = e.target.closest('.modal-overlay, .photo-modal');
    if (overlay && e.target === overlay) overlay.classList.remove('show');
    var dialog = e.target.closest('.dialog-overlay');
    if (dialog && e.target === dialog) dialog.remove();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var overlay = openOverlay();
      if (overlay) {
        if (overlay.classList.contains('dialog-overlay')) overlay.remove();
        else overlay.classList.remove('show');
        return;
      }
      toggleSidebar(false);
    }
    if (e.key !== 'Tab') return;
    var modal = document.querySelector('.modal-overlay.show, .photo-modal.show');
    if (!modal) return;
    var list = focusables(modal);
    if (list.length === 0) return;
    var first = list[0];
    var last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!modal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });
</script>
          `}
        </body>
      </html>
    </>
  );
}

function RawHtml({ html: htmlStr }: { html: string }) {
  return { html: htmlStr, toString() { return htmlStr; }, isEscaped: true };
}
