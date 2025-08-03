/**
 * 族谱功能页面配置
 * 
 * 定义所有族谱级别的功能页面及其配置信息
 */

import {
  Users,
  TreePine,
  Home,
  Calendar,
  ImageIcon,
  BarChart3,
} from 'lucide-react';
import { GenealogyPageConfig } from '@/types/tab';

/**
 * 族谱功能页面配置列表
 */
export const genealogyPages: GenealogyPageConfig[] = [
  {
    id: 'persons',
    name: '人员管理',
    path: 'persons',
    icon: Users,
    description: '管理家族成员信息',
  },
  {
    id: 'tree',
    name: '族谱树图',
    path: 'tree',
    icon: TreePine,
    description: '可视化家族关系',
  },
  {
    id: 'families',
    name: '家庭管理',
    path: 'families',
    icon: Home,
    description: '管理家庭单位',
  },
  {
    id: 'events',
    name: '事件管理',
    path: 'events',
    icon: Calendar,
    description: '记录重要时间节点',
  },
  {
    id: 'media',
    name: '媒体管理',
    path: 'media',
    icon: ImageIcon,
    description: '管理照片和文档',
  },
  {
    id: 'statistics',
    name: '统计分析',
    path: 'statistics',
    icon: BarChart3,
    description: '数据统计和趋势',
  },
];

/**
 * 默认打开的页面
 */
export const defaultGenealogyPage = genealogyPages[0]; // 人员管理

/**
 * 根据路径获取页面配置
 */
export function getGenealogyPageByPath(path: string): GenealogyPageConfig | undefined {
  return genealogyPages.find(page => page.path === path);
}

/**
 * 根据ID获取页面配置
 */
export function getGenealogyPageById(id: string): GenealogyPageConfig | undefined {
  return genealogyPages.find(page => page.id === id);
}

/**
 * 生成完整的族谱页面路径
 */
export function buildGenealogyPagePath(projectId: string, genealogyId: string, pagePath: string): string {
  return `/project/${projectId}/genealogy/${genealogyId}/${pagePath}`;
}