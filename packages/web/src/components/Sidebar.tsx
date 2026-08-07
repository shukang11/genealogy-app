/** @jsxImportSource hono/jsx */
/**
 * Sidebar Component — navigation sidebar for all SSR pages (Hono JSX).
 */

interface NavLink {
  href: string;
  label: string;
  icon: string;
  page: string;
}

const PRIMARY_LINKS: NavLink[] = [
  { href: "/", label: "总览", icon: "fa-regular fa-compass", page: "dashboard" },
  { href: "/persons", label: "族人", icon: "fa-regular fa-users", page: "persons" },
  { href: "/family-tree", label: "世系图", icon: "fa-regular fa-sitemap", page: "family-tree" },
  { href: "/editor", label: "编辑", icon: "fa-regular fa-pen-to-square", page: "editor" },
  { href: "/validation", label: "校验", icon: "fa-regular fa-circle-check", page: "validation" },
];

const TOOL_LINKS: NavLink[] = [
  { href: "/generations", label: "世代管理", icon: "fa-regular fa-layer-group", page: "generations" },
  { href: "/generate", label: "生成输出", icon: "fa-regular fa-file-export", page: "generate" },
  { href: "/settings", label: "设置", icon: "fa-regular fa-gear", page: "settings" },
];

function NavLinks({ links, currentPage, activePage }: {
  links: NavLink[];
  currentPage: string;
  activePage?: string;
}) {
  return (
    <>
      {links.map((l) => {
        const isActive = l.page === currentPage || (activePage && l.page === activePage);
        return (
          <a href={l.href} class={`nav-link${isActive ? " active" : ""}`}>
            <i class={l.icon}></i>
            {l.label}
          </a>
        );
      })}
    </>
  );
}

export interface SidebarProps {
  currentPage: string;
  activePage?: string;
}

export function Sidebar({ currentPage, activePage = "" }: SidebarProps) {
  return (
    <>
      <aside class="sidebar">
        <div class="sidebar-brand">
          <h1><i class="fa-regular fa-pen-to-square"></i>样例</h1>
          <p>家谱管理系统</p>
        </div>
        <nav class="sidebar-nav">
          <NavLinks links={PRIMARY_LINKS} currentPage={currentPage} activePage={activePage} />
        </nav>
        <div class="sidebar-section">
          <NavLinks links={TOOL_LINKS} currentPage={currentPage} activePage={activePage} />
        </div>
      </aside>
      <div class="mobile-header">
        <button
          class="menu-toggle"
          onclick="document.querySelector('.sidebar').style.display='flex'"
          aria-label="Toggle menu"
        >
          <i class="fa-regular fa-bars"></i>
        </button>
        <h1>样例</h1>
      </div>
    </>
  );
}
