/**
 * Tab系统相关类型定义
 */

import { LucideIcon } from 'lucide-react';

/**
 * Tab标签页数据结构
 */
export interface Tab {
  /** 唯一标识符 */
  id: string;
  /** 显示名称 */
  name: string;
  /** 路由路径 */
  path: string;
  /** 图标组件 */
  icon: LucideIcon;
  /** 是否可关闭 */
  closable?: boolean;
  /** 是否为默认标签 */
  isDefault?: boolean;
}

/**
 * Tab系统状态
 */
export interface TabState {
  /** 已打开的标签页列表 */
  openTabs: Tab[];
  /** 当前激活的标签页ID */
  activeTabId: string | null;
  /** 最大标签页数量限制 */
  maxTabs: number;
}

/**
 * Tab操作类型
 */
export type TabAction =
  | { type: 'ADD_TAB'; payload: Tab }
  | { type: 'REMOVE_TAB'; payload: string }
  | { type: 'SET_ACTIVE_TAB'; payload: string }
  | { type: 'CLEAR_ALL_TABS' }
  | { type: 'LOAD_TABS'; payload: TabState };

/**
 * 族谱功能页面配置
 */
export interface GenealogyPageConfig {
  id: string;
  name: string;
  path: string;
  icon: LucideIcon;
  description?: string;
}

/**
 * Tab上下文接口
 */
export interface TabContextType {
  /** 当前状态 */
  state: TabState;
  /** 添加新标签页 */
  addTab: (tab: Omit<Tab, 'id'>) => void;
  /** 移除标签页 */
  removeTab: (tabId: string) => void;
  /** 设置激活标签页 */
  setActiveTab: (tabId: string) => void;
  /** 清空所有标签页 */
  clearAllTabs: () => void;
  /** 获取当前激活的标签页 */
  getActiveTab: () => Tab | null;
  /** 检查标签页是否存在 */
  hasTab: (path: string) => boolean;
  /** 根据路径查找标签页 */
  findTabByPath: (path: string) => Tab | null;
}