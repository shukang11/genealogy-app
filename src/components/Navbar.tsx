import { A } from "@solidjs/router";
import { routes } from "@/lib/routes";

export default function Navbar() {
  return (
    <nav class="navbar is-fixed-top" role="navigation" aria-label="main navigation">
      <div class="navbar-brand">
        <A class="navbar-item" href="/">
          家谱系统
        </A>

        <a role="button" class="navbar-burger" aria-label="menu" aria-expanded="false">
          <span aria-hidden="true"></span>
          <span aria-hidden="true"></span>
          <span aria-hidden="true"></span>
        </a>
      </div>

      <div class="navbar-menu">
        <div class="navbar-start">
          <For each={routes}>
            {(route) => (
              <A class="navbar-item" href={route.path}>
                {route.title}
              </A>
            )}
          </For>
        </div>
      </div>
    </nav>
  );
} 