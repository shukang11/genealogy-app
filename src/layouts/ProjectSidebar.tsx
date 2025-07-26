/**
 * 项目侧边栏导航
 * 
 * 包含项目概览、族谱列表、快捷功能等
 */

import { Link, useLocation } from 'react-router-dom';
import { 
  BarChart3, 
  TreePine, 
  Users, 
  FolderOpen,
  Plus,
  Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ROUTES } from '../router/types';
import { useRouteInfo } from '../router/utils';
import { useGenealogies } from '../hooks';

interface ProjectSidebarProps {
  isOpen: boolean;
}

export function ProjectSidebar({ isOpen }: ProjectSidebarProps) {
  const location = useLocation();
  const { projectId } = useRouteInfo();
  const { data: genealogies } = useGenealogies(projectId || null);

  if (!isOpen) return null;

  const navigationItems = [
    {
      label: '项目概览',
      path: ROUTES.PROJECT_OVERVIEW(projectId!),
      icon: BarChart3,
    },
    {
      label: '族谱管理',
      path: ROUTES.PROJECT_GENEALOGIES(projectId!),
      icon: TreePine,
    },
  ];

  const isActivePath = (path: string) => location.pathname === path;

  return (
    <aside className="fixed left-0 top-16 bottom-0 w-64 bg-white border-r border-gray-200 overflow-y-auto">
      <div className="p-4 space-y-6">
        {/* 主导航 */}
        <nav className="space-y-2">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = isActivePath(item.path);
            
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-50 text-primary-700 border-r-2 border-primary-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-primary-600' : 'text-gray-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* 族谱列表 */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">族谱列表</CardTitle>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-2">
              {genealogies?.map((genealogy) => (
                <Link
                  key={genealogy.id}
                  to={ROUTES.GENEALOGY_PERSONS(projectId!, genealogy.id)}
                  className="block p-2 rounded-md hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center space-x-2">
                    <TreePine className="w-4 h-4 text-green-600" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {genealogy.name}
                      </p>
                      <div className="flex items-center space-x-1 mt-1">
                        <Badge variant="outline" className="text-xs">
                          {genealogy.total_persons}人
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {genealogy.total_families}家庭
                        </Badge>
                      </div>
                    </div>
                  </div>
                </Link>
              )) || (
                <div className="text-center py-4 text-gray-500">
                  <TreePine className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                  <p className="text-sm">暂无族谱</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 快捷操作 */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">快捷操作</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-2">
              <Button variant="outline" size="sm" className="w-full justify-start">
                <Users className="w-4 h-4 mr-2" />
                添加人员
              </Button>
              <Button variant="outline" size="sm" className="w-full justify-start">
                <FolderOpen className="w-4 h-4 mr-2" />
                导入数据
              </Button>
              <Button variant="outline" size="sm" className="w-full justify-start">
                <BarChart3 className="w-4 h-4 mr-2" />
                生成报告
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 最近活动 */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">最近活动</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-3">
              <div className="flex items-start space-x-2">
                <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-600">张小明 添加了出生信息</p>
                  <p className="text-xs text-gray-400">2分钟前</p>
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-600">李四 更新了联系方式</p>
                  <p className="text-xs text-gray-400">1小时前</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </aside>
  );
}