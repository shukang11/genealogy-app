# 文档总览

Genealogy Generator 是一个**族谱编译器**。它将用户按世代组织在 TOML 文件中的家族数据，经过解析 → 验证 → 关系推导 → 生成的流水线，编译为精美的交互式 HTML 族谱。

一个最小项目的目录结构如下：

```
my-family/
├── genealogy.yaml          ← 项目配置
├── gen01_第一世/
│   └── persons.toml        ← [meta] + [[persons]] + [[unions]] + [[child_links]]
└── gen02_第二世/
    └── persons.toml
```

运行 `genealogy generate` 后，系统输出一个可在浏览器中打开的 `output/index.html`。

> [架构总图 →](./architecture.md) &nbsp;|&nbsp; [数据与流水线 →](./topics/pipeline/) &nbsp;|&nbsp; [成品输出 →](./topics/artifacts/)

## 文档目录

<!-- nav-auto -->

## 交互原型

[家谱可视化](../prototypes/family-tree.html): 基于 D3.js 的交互式家谱图，支持缩放、搜索、点击查看详情。

## 快速开始

请阅读根目录下的 `README.md` 获取最基础的安装和运行指令。
核心开发原则请参考 `AGENTS.md`。
