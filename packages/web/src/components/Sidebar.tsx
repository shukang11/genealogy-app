/** @jsxImportSource hono/jsx */
/**
 * Sidebar Component — navigation sidebar for all SSR pages (Hono JSX).
 *
 * 方向 B「数据工作台」：按录入 / 核对 / 交付分组；编辑资料页高亮「族人」。
 */

interface NavLink {
  href: string;
  label: string;
  icon: string;
  page: string;
}

const INPUT_LINKS: NavLink[] = [
  { href: "/", label: "总览", icon: "fa-regular fa-compass", page: "dashboard" },
  { href: "/persons", label: "族人", icon: "fa-regular fa-address-book", page: "persons" },
  { href: "/new", label: "新增族人", icon: "fa-regular fa-user", page: "new" },
  // 世系图：fa-sitemap 无免费 regular 字形，保留实心（淡化色处理，见 notes）
  { href: "/family-tree", label: "世系图", icon: "fa-solid fa-sitemap", page: "family-tree" },
];

const CHECK_LINKS: NavLink[] = [
  { href: "/validation", label: "校验", icon: "fa-regular fa-circle-check", page: "validation" },
  { href: "/generations", label: "世代管理", icon: "fa-regular fa-object-group", page: "generations" },
  { href: "/activity", label: "活动", icon: "fa-regular fa-clock", page: "activity" },
];

const DELIVERY_LINKS: NavLink[] = [
  { href: "/generate", label: "生成输出", icon: "fa-regular fa-file-lines", page: "generate" },
];

const FOOTER_LINKS: NavLink[] = [
  // 设置：fa-gear 无免费 regular 字形，保留实心（淡化色处理，见 notes）
  { href: "/settings", label: "设置", icon: "fa-solid fa-gear", page: "settings" },
  { href: "/about", label: "关于", icon: "fa-regular fa-circle-question", page: "about" },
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
      <aside class="sidebar" id="sidebar">
        <button type="button" class="sidebar-close" onclick="toggleSidebar(false)" aria-label="关闭导航">×</button>
        <div class="sidebar-brand">
          <h1><i class="fa-regular fa-pen-to-square"></i>样例</h1>
          <p>续修于丙午年</p>
        </div>
        <nav class="sidebar-nav">
          <div class="sidebar-section">
            <div class="label">录入</div>
            <NavLinks links={INPUT_LINKS} currentPage={currentPage} activePage={activePage} />
          </div>
          <div class="sidebar-section">
            <div class="label">核对</div>
            <NavLinks links={CHECK_LINKS} currentPage={currentPage} activePage={activePage} />
          </div>
          <div class="sidebar-section">
            <div class="label">交付</div>
            <NavLinks links={DELIVERY_LINKS} currentPage={currentPage} activePage={activePage} />
          </div>
        </nav>
        <div class="sidebar-footer">
          <NavLinks links={FOOTER_LINKS} currentPage={currentPage} activePage={activePage} />
        </div>
      </aside>
      <div class="mobile-header">
        <button
          class="menu-toggle"
          id="menu-toggle"
          type="button"
          onclick="toggleSidebar(true)"
          aria-label="打开导航"
          aria-controls="sidebar"
          aria-expanded="false"
        >
          <i class="fa-solid fa-bars"></i>
        </button>
        <h1>样例</h1>
      </div>
    </>
  );
}
