/**
 * Layout Component — full HTML shell with sidebar for SSR pages (Hono JSX).
 */

import { html } from "hono/html";
import { Sidebar } from "./Sidebar";
import { project } from "../lib/state";

export interface LayoutProps {
  title: string;
  currentPage: string;
  activePage?: string;
  extraHead?: string;
  children?: unknown;
}

export function Layout({ title, currentPage, activePage = "", extraHead, children }: LayoutProps) {
  const projectName = project?.getMetadata().name ?? "";
  const titleSuffix = projectName ? `${projectName} — 样例` : "样例";

  return (
    <>
      {html`<!DOCTYPE html>`}
      <html lang="zh-CN">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>{title} — {titleSuffix}</title>
          <link rel="stylesheet" href="/assets/shared.css" />
          <link rel="stylesheet" href="/assets/vendor/fontawesome/css/all.min.css" />
          <RawHtml html={extraHead ?? ""} />
          <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📜</text></svg>" />
        </head>
        <body>
          <div class="app">
            {project ? <Sidebar currentPage={currentPage} activePage={activePage} /> : null}
            <main class="main" data-state="normal">
              {children}
            </main>
          </div>
          {html`
<script>
  document.addEventListener('click', function(e) {
    var sidebar = document.querySelector('.sidebar');
    var toggle = e.target.closest('.menu-toggle');
    if (toggle) {
      sidebar.style.display = 'flex';
      return;
    }
    if (sidebar && sidebar.style.display === 'flex' && !sidebar.contains(e.target) && !e.target.closest('.menu-toggle')) {
      sidebar.style.display = '';
    }
  });
</script>
<script src="/assets/main.js"></script>
          `}
        </body>
      </html>
    </>
  );
}

function RawHtml({ html: htmlStr }: { html: string }) {
  return { html: htmlStr, toString() { return htmlStr; }, isEscaped: true };
}
