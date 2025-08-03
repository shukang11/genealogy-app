/**
 * 应用顶部导航栏
 * 
 * 新设计：左侧Logo，右侧工作区选择器 + 设置按钮
 */

import { Link } from 'react-router-dom';
import { 
  TreePine, 
  Settings, 
  ChevronDown,
  Menu 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCurrentProject, useAppStore } from '@/store';

interface AppHeaderProps {
  onMenuClick?: () => void;
  showMenuButton?: boolean;
}

export function AppHeader({ onMenuClick, showMenuButton = false }: AppHeaderProps) {
  const currentProject = useCurrentProject();
  const { isLoading } = useAppStore();

  return (
    <header className="sticky top-0 z-50 w-full h-15 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="w-full h-full flex items-center justify-between px-4">
        {/* Left Section - Logo */}
        <div className="flex items-center space-x-4">
          {/* Mobile Menu Button */}
          {showMenuButton && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onMenuClick}
              className="md:hidden"
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}

          {/* Logo */}
          <Link 
            to="/projects" 
            className="flex items-center space-x-3 hover:opacity-80 transition-opacity"
          >
            <TreePine className="h-7 w-7 text-primary" />
            <div className="hidden sm:block">
              <h1 className="text-lg font-bold text-foreground">族谱应用</h1>
            </div>
          </Link>
        </div>

        {/* Right Section - Workspace Info + Settings */}
        <div className="flex items-center space-x-3">
          {/* Current Workspace Display */}
          {isLoading ? (
            <div className="flex items-center space-x-2 text-sm text-muted-foreground">
              <div className="animate-spin rounded-full h-4 w-4 border-b border-current"></div>
              <span>加载工作区...</span>
            </div>
          ) : currentProject ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="min-w-[140px] justify-between">
                  <span className="truncate">{currentProject.name}</span>
                  <ChevronDown className="h-4 w-4 ml-2 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[200px]">
                <div className="px-2 py-1.5 text-sm font-medium text-muted-foreground">
                  当前工作区
                </div>
                <DropdownMenuSeparator />
                <div className="px-2 py-2">
                  <div className="font-medium text-sm">{currentProject.name}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {currentProject.genealogy_count || 0} 个族谱
                  </div>
                  {currentProject.description && (
                    <div className="text-xs text-muted-foreground mt-1">
                      {currentProject.description}
                    </div>
                  )}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/projects" className="w-full cursor-pointer">
                    + 管理工作区
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="text-sm text-muted-foreground">
              无工作区
            </div>
          )}

          {/* Settings Button */}
          <Button variant="ghost" size="sm" asChild>
            <Link to="/settings">
              <Settings className="h-4 w-4" />
              <span className="hidden lg:inline ml-2">设置</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}