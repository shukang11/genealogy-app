/**
 * 应用顶部导航栏
 * 
 * 包含 Logo、全局搜索、用户操作等
 */

import { Link, useLocation } from 'react-router-dom';
import { TreePine, Search, Settings, FolderPlus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ROUTES } from '../router/types';

export function AppHeader() {
  const location = useLocation();
  const isProjectsPage = location.pathname === '/projects';

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-sm border-b border-gray-200">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo 和应用名称 */}
        <Link to={ROUTES.PROJECTS} className="flex items-center space-x-3 hover:opacity-80 transition-opacity">
          <TreePine className="w-8 h-8 text-primary-600" />
          <div>
            <h1 className="text-xl font-bold text-gray-900">族谱应用</h1>
            <p className="text-xs text-gray-500">家族传承，数字记录</p>
          </div>
        </Link>

        {/* 中间搜索区域 */}
        <div className="flex-1 max-w-xl mx-8">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="搜索项目、族谱、人员..."
              className="pl-10 bg-white/50"
            />
          </div>
        </div>

        {/* 右侧操作区域 */}
        <div className="flex items-center space-x-2">
          {isProjectsPage && (
            <>
              <Button variant="outline" size="sm">
                <Upload className="w-4 h-4 mr-2" />
                导入
              </Button>
              <Button size="sm">
                <FolderPlus className="w-4 h-4 mr-2" />
                新建项目
              </Button>
            </>
          )}
          
          <Button variant="ghost" size="sm" asChild>
            <Link to={ROUTES.SETTINGS}>
              <Settings className="w-4 h-4" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}