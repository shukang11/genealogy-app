/**
 * 族谱页面头部导航
 * 
 * 包含返回按钮、族谱名称、功能导航等
 */

import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Users, TreePine, Heart, Calendar, Image, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROUTES } from '../router/types';
import { useRouteInfo } from '../router/utils';
import { useProject, useGenealogy } from '../hooks';

export function GenealogyHeader() {
  const location = useLocation();
  const { projectId, genealogyId } = useRouteInfo();
  const { data: project } = useProject(projectId || null);
  const { data: genealogy } = useGenealogy(genealogyId || null);

  const navigationItems = [
    {
      label: '人员管理',
      path: ROUTES.GENEALOGY_PERSONS(projectId!, genealogyId!),
      icon: Users,
    },
    {
      label: '族谱图谱',
      path: ROUTES.GENEALOGY_TREE(projectId!, genealogyId!),
      icon: TreePine,
    },
    {
      label: '家庭管理',
      path: ROUTES.GENEALOGY_FAMILIES(projectId!, genealogyId!),
      icon: Heart,
    },
    {
      label: '事件管理',
      path: ROUTES.GENEALOGY_EVENTS(projectId!, genealogyId!),
      icon: Calendar,
    },
    {
      label: '媒体管理',
      path: ROUTES.GENEALOGY_MEDIA(projectId!, genealogyId!),
      icon: Image,
    },
    {
      label: '统计报告',
      path: ROUTES.GENEALOGY_STATISTICS(projectId!, genealogyId!),
      icon: BarChart3,
    },
  ];

  const isActivePath = (path: string) => location.pathname === path;

  return (
    <header className="fixed top-0 left-0 right-0 z-40 bg-white border-b border-gray-200">
      {/* 顶部导航栏 */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to={ROUTES.PROJECT_GENEALOGIES(projectId!)}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              返回族谱管理
            </Link>
          </Button>

          <div className="border-l border-gray-300 pl-4">
            <div className="flex items-center space-x-2">
              <TreePine className="w-5 h-5 text-green-600" />
              <div>
                <h1 className="text-lg font-semibold text-gray-900">
                  {genealogy?.name || '加载中...'}
                </h1>
                <p className="text-sm text-gray-500">
                  {project?.name} • {genealogy?.total_persons || 0}人 • {genealogy?.total_families || 0}家庭
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 功能导航栏 */}
      <div className="h-12 flex items-center px-4 bg-gray-50">
        <nav className="flex space-x-1">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = isActivePath(item.path);
            
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-white text-primary-700 shadow-sm border border-gray-200'
                    : 'text-gray-600 hover:bg-white hover:text-gray-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-primary-600' : 'text-gray-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}