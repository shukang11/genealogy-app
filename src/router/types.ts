/**
 * 路由相关的类型定义
 */

import type { UUID } from '../types';

// 路由参数类型
export interface RouteParams {
  projectId?: UUID;
  genealogyId?: UUID;
}

// 路由路径常量
export const ROUTES = {
  // 应用级路由
  PROJECTS: '/projects',
  SETTINGS: '/settings',
  
  // 项目级路由
  PROJECT: (projectId: UUID) => `/project/${projectId}`,
  PROJECT_OVERVIEW: (projectId: UUID) => `/project/${projectId}/overview`,
  PROJECT_GENEALOGIES: (projectId: UUID) => `/project/${projectId}/genealogies`,
  
  // 族谱级路由
  GENEALOGY: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}`,
  GENEALOGY_PERSONS: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/persons`,
  GENEALOGY_TREE: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/tree`,
  GENEALOGY_FAMILIES: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/families`,
  GENEALOGY_EVENTS: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/events`,
  GENEALOGY_MEDIA: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/media`,
  GENEALOGY_STATISTICS: (projectId: UUID, genealogyId: UUID) => `/project/${projectId}/genealogy/${genealogyId}/statistics`,
} as const;

// 导航菜单项类型
export interface NavigationItem {
  key: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  path: string;
  children?: NavigationItem[];
}

// 面包屑类型
export interface BreadcrumbItem {
  label: string;
  path?: string;
}