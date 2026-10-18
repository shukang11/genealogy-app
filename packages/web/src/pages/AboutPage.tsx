/** @jsxImportSource hono/jsx */
/**
 * About Page — brand, version, and project overview (static info).
 *
 * Accessible without a loaded project (Layout hides the sidebar when none is
 * loaded). Version comes from the single source: root package.json（@genealogy/core 的 TOOL_VERSION）。
 */

import { TOOL_VERSION } from "@genealogy/core";
import { Layout } from "../components/Layout";

export default function AboutPage() {
  return (
    <Layout title="关于" currentPage="about">
      <div class="page-header">
        <h1>关于</h1>
        <div class="meta">样例 · 家谱管理系统</div>
      </div>

      <div class="card about-card">
        <div class="about-brand">
          <div class="logo"><i class="fa-solid fa-scroll"></i></div>
          <div>
            <h3>样例</h3>
            <span class="version">v{TOOL_VERSION}</span>
          </div>
        </div>
        <div class="about-desc">
          面向传统族谱编纂工作流的本地化工具，围绕「录入 → 校验 → 生成」三步展开，
          以世代（genNN）目录结构组织族人数据，最终编译为可发布的 HTML 族谱。
        </div>
        <div class="about-row"><span class="k">产品</span><span class="v">样例 · 家谱管理系统</span></div>
        <div class="about-row"><span class="k">版本</span><span class="v">v{TOOL_VERSION}</span></div>
        <div class="about-row"><span class="k">数据格式</span><span class="v">TOML（genealogy.yaml + genNN_*/persons.toml）</span></div>
        <div class="about-row"><span class="k">输出格式</span><span class="v">静态 HTML 族谱</span></div>
        <div class="about-row"><span class="k">文档</span><span class="v">README.md（项目根）</span></div>
      </div>
    </Layout>
  );
}