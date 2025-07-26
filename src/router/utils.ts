/**
 * 路由相关的工具函数
 */

import { useParams, useLocation, useNavigate } from 'react-router-dom';
import type { RouteParams, BreadcrumbItem } from './types';
import { ROUTES } from './types';
import type { UUID } from '../types';

/**
 * 获取当前路由参数的 hook
 */
export function useRouteParams(): RouteParams {
  return useParams() as RouteParams;
}

/**
 * 获取当前路由信息的 hook
 */
export function useRouteInfo() {
  const params = useRouteParams();
  const location = useLocation();
  const navigate = useNavigate();
  
  return {
    params,
    location,
    navigate,
    projectId: params.projectId,
    genealogyId: params.genealogyId,
  };
}

/**
 * 生成面包屑导航
 */
export function generateBreadcrumbs(
  pathname: string,
  projectName?: string,
  genealogyName?: string
): BreadcrumbItem[] {
  const breadcrumbs: BreadcrumbItem[] = [];
  
  // 总是包含项目管理首页
  breadcrumbs.push({
    label: '项目管理',
    path: ROUTES.PROJECTS,
  });
  
  // 解析路径段
  const segments = pathname.split('/').filter(Boolean);
  
  if (segments[0] === 'project' && segments[1]) {
    const projectId = segments[1] as UUID;
    
    // 项目级面包屑
    breadcrumbs.push({
      label: projectName || '项目',
      path: ROUTES.PROJECT_OVERVIEW(projectId),
    });
    
    if (segments[2] === 'overview') {
      breadcrumbs.push({ label: '概览' });
    } else if (segments[2] === 'genealogies') {
      breadcrumbs.push({ label: '族谱管理' });
    } else if (segments[2] === 'genealogy' && segments[3]) {
      const genealogyId = segments[3] as UUID;
      
      // 族谱级面包屑
      breadcrumbs.push({
        label: '族谱管理',
        path: ROUTES.PROJECT_GENEALOGIES(projectId),
      });
      
      breadcrumbs.push({
        label: genealogyName || '族谱',
        path: ROUTES.GENEALOGY_PERSONS(projectId, genealogyId),
      });
      
      // 具体功能页面
      if (segments[4]) {
        const pageNames: Record<string, string> = {
          persons: '人员管理',
          tree: '族谱图谱',
          families: '家庭管理',
          events: '事件管理',
          media: '媒体管理',
          statistics: '统计报告',
        };
        
        breadcrumbs.push({
          label: pageNames[segments[4]] || segments[4],
        });
      }
    }
  } else if (segments[0] === 'settings') {
    breadcrumbs.push({ label: '设置' });
  }
  
  return breadcrumbs;
}

/**
 * 检查当前路由是否匹配指定模式
 */
export function isActiveRoute(currentPath: string, targetPath: string): boolean {
  if (targetPath === currentPath) return true;
  
  // 支持通配符匹配
  if (targetPath.endsWith('/*')) {
    const basePath = targetPath.slice(0, -2);
    return currentPath.startsWith(basePath);
  }
  
  return false;
}

/**
 * 导航到指定路由的工具函数
 */
export function createNavigationHelpers(navigate: ReturnType<typeof useNavigate>) {
  return {
    // 导航到项目
    toProject: (projectId: UUID) => navigate(ROUTES.PROJECT_OVERVIEW(projectId)),
    
    // 导航到族谱
    toGenealogy: (projectId: UUID, genealogyId: UUID) => 
      navigate(ROUTES.GENEALOGY_PERSONS(projectId, genealogyId)),
    
    // 导航到族谱的特定功能
    toGenealogyFunction: (
      projectId: UUID, 
      genealogyId: UUID, 
      func: 'persons' | 'tree' | 'families' | 'events' | 'media' | 'statistics'
    ) => {
      const routes = {
        persons: ROUTES.GENEALOGY_PERSONS,
        tree: ROUTES.GENEALOGY_TREE,
        families: ROUTES.GENEALOGY_FAMILIES,
        events: ROUTES.GENEALOGY_EVENTS,
        media: ROUTES.GENEALOGY_MEDIA,
        statistics: ROUTES.GENEALOGY_STATISTICS,
      };
      navigate(routes[func](projectId, genealogyId));
    },
    
    // 返回上级
    back: () => navigate(-1),
    
    // 返回项目列表
    toProjects: () => navigate(ROUTES.PROJECTS),
  };
}