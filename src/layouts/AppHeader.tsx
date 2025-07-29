/**
 * 应用顶部导航栏
 * 
 * 包含 Logo、搜索按钮、设置按钮
 */

import { Link } from 'react-router-dom';
import { 
  TreePine, 
  Search, 
  Settings, 
  Menu 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from '@/components/ui/tooltip';

interface AppHeaderProps {
  onMenuClick?: () => void;
  showMenuButton?: boolean;
}

export function AppHeader({ onMenuClick, showMenuButton = false }: AppHeaderProps) {
  return (
    <TooltipProvider>
      <header className="sticky top-0 z-50 w-full h-16 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="w-full h-full flex items-center justify-between px-4">
          {/* Left Section - Logo + Search Button */}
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
              <TreePine className="h-8 w-8 text-primary" />
              <div className="hidden sm:block">
                <h1 className="text-xl font-bold text-foreground">族谱应用</h1>
                <p className="text-xs text-muted-foreground">家族传承，数字记录</p>
              </div>
            </Link>

            {/* Search Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Search className="h-4 w-4" />
                  <span className="hidden sm:inline ml-2">搜索</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>搜索项目、族谱、人员</p>
              </TooltipContent>
            </Tooltip>
          </div>

          {/* Right Section - Settings Button */}
          <div className="flex items-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/settings">
                    <Settings className="h-4 w-4" />
                    <span className="hidden sm:inline ml-2">设置</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>应用设置</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>
    </TooltipProvider>
  );
}