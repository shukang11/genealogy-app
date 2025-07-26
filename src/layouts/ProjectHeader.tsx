/**
 * 项目页面头部导航
 * 
 * 包含返回按钮、项目名称、面包屑导航等
 */

import { Link } from 'react-router-dom';
import { ArrowLeft, Search, Download, Settings, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ROUTES } from '../router/types';
import { useRouteInfo } from '../router/utils';
import { useProject } from '../hooks';

interface ProjectHeaderProps {
  onToggleSidebar: () => void;
}

export function ProjectHeader({ onToggleSidebar }: ProjectHeaderProps) {
  const { projectId } = useRouteInfo();
  const { data: project } = useProject(projectId || null);

  return (
    <header className="fixed top-0 left-0 right-0 z-40 bg-white border-b border-gray-200">
      <div className="h-16 flex items-center justify-between px-4">
        {/* 左侧：返回按钮 + 侧边栏切换 + 项目信息 */}
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="sm" asChild>
            <Link to={ROUTES.PROJECTS}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              返回
            </Link>
          </Button>
          
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={onToggleSidebar}
            className="lg:hidden"
          >
            <Menu className="w-4 h-4" />
          </Button>

          <div className="border-l border-gray-300 pl-4">
            <h1 className="text-lg font-semibold text-gray-900">
              {project?.name || '加载中...'}
            </h1>
            <p className="text-sm text-gray-500">
              {project?.description || '项目描述'}
            </p>
          </div>
        </div>

        {/* 中间：搜索框 */}
        <div className="flex-1 max-w-md mx-8">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="搜索族谱、人员..."
              className="pl-10"
            />
          </div>
        </div>

        {/* 右侧：操作按钮 */}
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            <Download className="w-4 h-4 mr-2" />
            导出
          </Button>
          
          <Button variant="ghost" size="sm">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}