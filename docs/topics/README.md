# Topics 索引

**产品规格的唯一真源**在 `docs/topics/<kebab-case>/`。本页列 topic 边界；总图 [§4 新行为挂哪](../architecture.md#4-新行为挂哪) 只链到此处。

## 边界

- 一个 topic = 一个可复述的产品问题域
- 跨 topic 只链接，不复述
- 禁止在 `docs/` 根再开「某 topic 的补充篇」

## Topic 清单

| Topic | 范围 |
|-------|------|
| [data-model/](data-model/) | 核心数据模型：Person / Relationship / ID 格式、独立关系模型、字段约束契约 |
| [pipeline/](pipeline/) | 处理流水线：解析 → 验证 → 关系推导 → 生成 的四步引擎编排 |
| [artifacts/](artifacts/) | 生成流程、渲染层、Web 预览层、PDF 导出、插件扩展接口 |
| [product/](product/) | 产品定位（双层用户模型、价值主张）与当前技术栈 |

## 新建 topic

1. 建目录 `docs/topics/<kebab-case>/`
2. 复制 `docs/topics/_example/` 为 `<kebab-case>/00-index.md`（改标题与各节正文：`## 范围`、`## 行为契约`、`## 失败与边界`、`## 相关链接`）
3. 在 `architecture.md` §4 增加一行并链到本 topic

> 参考文件统一命名 `00-index.md`；不要用 `README.md`（spec-anchor 视为 deprecated）。
