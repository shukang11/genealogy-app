---
nav:
  title: 架构总图
  order: 10
---

# 架构总图

薄总图：只导航，不压缩细则。产品规格细则一律在 `docs/topics/<topic>/`，决策记录在 `.agents/notes/`。

## 1. 系统是什么

Genealogy Generator 是一个**族谱编译器**：维护者把家族数据按世代组织进 TOML 文件，工具经解析 → 验证 → 关系推导 → 生成流水线，编译为可交互的 HTML 族谱（可选 PDF 书册）。数据全程本地，成品面向家族成员阅读。

## 2. 组成

```text
packages/
├── cli/        # cac + Ink：init / generation add / validate / generate / serve / id / stats / template / dev
├── core/       # 解析（smol-toml+Zod）、模型、关系推导、L1-L3 校验、生成器、资源/图片管线、PDF 输出
├── renderer/   # TemplateRenderer 实现：React/JSX 渲染 HTML 字符串；自带静态资产
└── web/        # 维护台薄壳：Hono + React/JSX SSR，读写一律经 core（不做直接文件操作）
```

成品：`output/index.html`（+ 可选 `genealogy.pdf`）；预览：`serve` 起维护台（端口 3000/3001 占用自增）或 `dev` 静态预览。

## 3. 主链路

```text
TOML 项目文件 → 解析 → 验证（L1 结构 → L2 完整性 → L3 关系一致性）→ 关系推导（织成家族树）→ 生成（core 调 TemplateRenderer）→ output/ 静态 HTML + 资源
```

## 4. 新行为挂哪

| 目标 | 机制 / 目录 | 细节见 |
|------|-------------|--------|
| 数据模型、字段约束、ID 格式 | `packages/core/src/models.ts`（+ 目录约定） | [topics/data-model/](topics/data-model/) |
| 解析、校验、关系推导、流水线编排 | `packages/core/src/` | [topics/pipeline/](topics/pipeline/) |
| 成品生成、PDF、插件扩展接口 | `packages/renderer/`、`packages/core/src/generator|output` | [topics/artifacts/](topics/artifacts/) |
| 产品定位、技术栈 | `packages/*` 各包 | [topics/product/](topics/product/) |
