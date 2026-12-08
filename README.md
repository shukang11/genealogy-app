# genealogy — 族谱编译器

一个本地优先的族谱编译工具：维护者用命令行把家族数据写进一个 `family.toml`，工具经「解析 → 校验 → 渲染 → 输出」编译为可直接打开的 HTML 族谱（可选 PDF 书册）。数据全程本地，成品面向家族成员阅读。

## 核心特性

- **单文件数据**：一个项目 = 一个 `family.toml`。一人一行，婚配 / 子女 / 出嗣 / 外嫁是四张关系表，没有关系边表、没有枚举。
- **无世代心智的 CLI**：`add` / `edit` 从关系推出世代——有父按「父世 + 1」，有配按「配同世」，目标世不存在自动补桶；`--gen` 只在断代时当锚点。
- **纯 TS 单包**：模板是字符串、命令是函数，没有前端框架、没有 SSR、没有 Ink 渲染循环，每个命令都能直接单测。
- **结构化校验**：5 条可判规则（id 唯一且世代连续、引用存在、挂靠跨一代、该有父的要有父、一人一户）；缺父只报 warning，不拦成品生成。
- **本地优先**：数据与处理全部在本地，无任何云依赖；导出站 `file://` 直接可开。
- **融合版世代名录**：按世分区的夫妻合卡网格，同父兄弟姐妹成组；单击卡片按需画出向上祖先链与向下直系子女，双击（或点「详情」/配偶名）开人物抽屉。

## 环境要求

- [Bun](https://bun.sh/) 1.0+（运行时 + 包管理器 + 测试）
- 可选：Node.js + Chromium 内核浏览器（Edge / Chrome，或 `bunx playwright install chromium`）——只有 `generate --pdf` 需要。

## 快速开始

```bash
bun install

# 新建项目（一个目录 + 一个 family.toml，含第一世）
bun run src/cli/main.ts init sample-project
cd sample-project

# 录人：世代由关系推出
bun run ../src/cli/main.ts add 光祖 --gen 1 --note "自山西迁居，为始迁祖"
bun run ../src/cli/main.ts add 周氏 --spouse 1-k1zr9c
bun run ../src/cli/main.ts add 文起 --father 1-k1zr9c --rank 长子
bun run ../src/cli/main.ts add 文昇 --father 1-k1zr9c --rank 次子

# 查、改、删
bun run ../src/cli/main.ts find 文
bun run ../src/cli/main.ts show 2-k5ymzs
bun run ../src/cli/main.ts edit 2-k5ymzs --zi 季甫 --father 1-k1zr9c
bun run ../src/cli/main.ts rm 2-k5ymzs            # 有子女 / 嗣子时默认拦住
bun run ../src/cli/main.ts rm 2-k5ymzs --force    # 连带清掉 m/c/a/o 引用

# 校验与出成品
bun run ../src/cli/main.ts validate
bun run ../src/cli/main.ts generate              # output/index.html + assets/ + resources/
bun run ../src/cli/main.ts generate --pdf        # 另出 output/genealogy.pdf
bun run ../src/cli/main.ts stats
```

> `bun link` 之后可以直接用 `genealogy <命令>`。

## 命令一览

| 命令 | 作用 |
|---|---|
| `init <name>` | 建项目目录与 `family.toml`（第一世「始祖」） |
| `add <name>` | 加人：`--father` / `--spouse` / `--adopt-father` 推出世代，`--gen` 断代锚点，另有 `--sex --rank --zi --born --died --note --photo --married-out` |
| `edit <id>` | 改人：基础字段（空串清空）、`--father`（改父并迁世）、`--order`（同辈调序）、`--add-spouse` / `--remove-spouse`、`--adopt-father`、`--married-out` |
| `rm <id>` | 删人并清掉全部引用；有子女 / 嗣子时需 `-f, --force` |
| `find <query>` | 按姓名 / 字号 / id / 备注模糊检索，一行一人 |
| `show <id>` | 族人详情与直系关系（父、配、子女、嗣父 / 嗣子、外嫁） |
| `validate` | 5 条结构规则 + 照片缺档检查 |
| `generate` | 出 HTML（`--output`、`--pdf`）；`-t` 仅为兼容旧值，传其它模板名会温和提示并统一输出融合版 |
| `stats` | 规模、婚配户数、关系数与世代分布 |

## 数据格式（概要）

```toml
name = "sample-project"
title = "样例族谱"
version = "0.1.0"
template = "fused"               # 旧文件写 modern 也能读，导出统一为融合版

# ══ 第三世 · 守贵 守荣
[[g]]
n = 3
name = "第三世"
char = "光"
p = [                                       # 人。一人一行
  { id = "3-shougui", name = "守贵", sex = "m", rank = "长子" },
  { id = "3-changshi", name = "常氏", sex = "f" },
  { id = "3-shourong", name = "守荣", sex = "m", rank = "次子", zi = "仲甫" },
]
m = [["3-shougui", "3-changshi"]]           # 婚配：第一位丈夫，其余按元配、继配
c = { "3-shourong" = ["4-jiwen"] }          # 子女：父 → 子，次序即排行（右为长）
a = { "2-wenqi" = ["3-shourong"] }          # 出嗣：嗣父 → 嗣子（孩子同时在生父 c 里）
o = { "14-lianzhen" = "毛门王守义" }       # 外嫁：女儿 → 外族丈夫，不立档
```

字段约束、校验规则、成品契约见 [`docs/SPEC.md`](docs/SPEC.md)。

## 目录结构

```text
src/
├── core/            # 数据与输出：family（格式 / 索引 / 校验 / 统计）、edit（纯函数写操作）、
│                    # project（文件入口 + 照片 + 版本）、output（HTML / PDF 插件）、pdf-worker.mjs
├── renderer/        # 纯 TS 字符串模板：融合版世代名录 / pdf + 页面骨架 + 人物抽屉脚本源
└── cli/             # cac 注册与分派 + commands/（项目命令、族人命令）+ io 外壳
assets/              # 导出站静态资产（唯一真源）：css / js / vendor（Font Awesome）
tests/               # bun:test：core / cli / renderer
docs/                # 产品规格（唯一一页 SPEC.md），spec-anchor 可预览
fixtures/            # 端到端样例项目
ocr/                 # 谱页 OCR 实验（独立子项目，不参与构建）
```

## 开发

```bash
bun test                       # 全部测试
bunx tsc --noEmit              # 类型检查
```

提交前跑 `bun test`（`.githooks/` 会在提交时自动跑，启用方式见 `AGENTS.md`）。

## 名录交互

- **单击**卡片：聚焦该人，完整向上追溯生父 + 嗣父直至始祖，并向下连直系子女（亲生 + 嗣子）；旁支柔化，连线从父卡底边中点落到子卡顶边中点。嗣父 / 嗣子边用虚线。
- **双击**卡片、点卡片上的「详情」、聚焦条「查看详情」或任一配偶名：打开人物抽屉。
- **退出聚焦**：再次单击同一卡片、点击空白、点聚焦条「清除」或按 `Esc`。
- 顶部搜索按姓名 / 字 / 备注 / 配偶名过滤；世代快速跳转栏一键滚到某一世。

**单一事实源**：

- 视觉 token：`assets/css/tokens.css`（导出站消费同一份，不另存副本）
- 人物抽屉脚本：`src/renderer/person-panel.ts` → `bun build` 出 `assets/js/person-panel.js`（逐字节守卫）
- 工具版本：只在 root `package.json`，代码读 `TOOL_VERSION`

## 文档

- `docs/SPEC.md`：产品规格（数据格式、校验、链路、成品契约）
- `docs/AGENTS.md`：文档写作规则
- `.agents/notes/`：决策记录
- `handoff/active.md`：同任务多会话交接

## 许可证

MIT License
