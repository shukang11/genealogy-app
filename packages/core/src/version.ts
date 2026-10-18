/**
 * 工具版本的**单一来源**。
 *
 * 只从仓库根 `package.json` 的 `version` 读；页面、原型与测试不要再写字面版本号。
 * 消费方：
 *   - 维护台「关于」页与仪表盘的版本标记、`/api/spec-anchor…/meta` 一类接口；
 *   - 新建项目时写入 `genealogy.yaml` 的 `project.version` 初值（用户可自行改，
 *     重写配置时保留，见 Project.rewriteMetadata）。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const rootPackagePath = join(import.meta.dir, "..", "..", "..", "package.json");

/** 产品（工具）版本，形如 `0.1.0`；`v` 前缀由展示方按需添加。 */
export const TOOL_VERSION: string = (
  JSON.parse(readFileSync(rootPackagePath, "utf8")) as { version: string }
).version;
