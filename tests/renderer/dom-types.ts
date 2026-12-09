/**
 * happy-dom 版的 DOM 类型出口。
 *
 * 这些测试把 happy-dom 的 `Window` 装到 `globalThis` 上，运行时用的是 happy-dom 的节点类，
 * 但 TS 默认取 `lib.dom` 的全局同名类型 —— 两套结构互不兼容（happy-dom 的 `Element`
 * 没有 `clientWidth` 等布局属性，`Event` 也没有 `isTrusted`），于是每条 DOM 调用都在
 * `tsc --noEmit` 里飘红。
 *
 * 用法：测试文件顶部 `import type { Element } from "./dom-types"`，同名的局部导入会遮蔽
 * 全局 `lib.dom` 类型，让文件内的类型判断与运行时实现对齐。
 *
 * `ParentNode` 在 happy-dom 里没有对应导出，映射到它的 `Element`：本仓库的查询 API
 * （`querySelectorAll` / `children`）在 happy-dom 上都落在 `Element` 上。
 */
export type {
  Element,
  HTMLElement,
  HTMLButtonElement,
  HTMLInputElement,
  HTMLImageElement,
  Event,
  MouseEvent,
  KeyboardEvent,
} from "happy-dom";

export type { Element as ParentNode } from "happy-dom";
