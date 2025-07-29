/**
 * 应用侧边栏组件
 * 
 * 包含导航菜单、项目信息等
 */

import { Link, useLocation } from 'react-router-dom';
import { 
  TreePine, 
  Home, 
  Settings, 
  Users, 
  FileText,
  BarChart3,
  FolderOpen
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useProject } from '@/context/ProjectContext';

interface AppSidebarProps {
  onNavigate?: () => void;
}

export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const location = useLocation();
  const { currentProject, isProjectSelected } = useProject();

  const handleNavClick = () => {
    onNavigate?.();
  };

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="flex-1 px-3 py-4">
        {/* 主导航 */}
        <div className="space-y-2">
          <h2 className="mb-2 px-3 text-sm font-semibold text-muted-foreground">
            主导航
          </h2>
          
          <Button
            variant={isActive('/projects') ? 'secondary' : 'ghost'}
            className={cn(
              'w-full justify-start',
              isActive('/projects') && 'bg-secondary'
            )}
            asChild
            onClick={handleNavClick}
          >
            <Link to="/projects">
              <Home className="mr-2 h-4 w-4" />
              项目管理
            </Link>
          </Button>

          <Button
            variant={isActive('/settings') ? 'secondary' : 'ghost'}
            className={cn(
              'w-full justify-start',
              isActive('/settings') && 'bg-secondary'
            )}
            asChild
            onClick={handleNavClick}
          >
            <Link to="/settings">
              <Settings className="mr-2 h-4 w-4" />
              应用设置
            </Link>
          </Button>
        </div>

        <Separator className="my-4" />

        {/* 族谱功能 */}
        <div className="space-y-2">
          <h2 className="mb-2 px-3 text-sm font-semibold text-muted-foreground">
            族谱功能
          </h2>
          
          <Button
            variant="ghost"
            className="w-full justify-start"
            disabled
          >
            <Users className="mr-2 h-4 w-4" />
            人员管理
            <Badge variant="outline" className="ml-auto text-xs">
              即将上线
            </Badge>
          </Button>

          <Button
            variant="ghost"
            className="w-full justify-start"
            disabled
          >
            <TreePine className="mr-2 h-4 w-4" />
            族谱树图
            <Badge variant="outline" className="ml-auto text-xs">
              即将上线
            </Badge>
          </Button>

          <Button
            variant="ghost"
            className="w-full justify-start"
            disabled
          >
            <FileText className="mr-2 h-4 w-4" />
            关系管理
            <Badge variant="outline" className="ml-auto text-xs">
              即将上线
            </Badge>
          </Button>

          <Button
            variant="ghost"
            className="w-full justify-start"
            disabled
          >
            <BarChart3 className="mr-2 h-4 w-4" />
            统计分析
            <Badge variant="outline" className="ml-auto text-xs">
              即将上线
            </Badge>
          </Button>
        </div>
      </ScrollArea>

      {/* 底部当前项目信息 */}
      <div className="border-t p-4">
        {isProjectSelected && currentProject ? (
          <div className="flex items-center space-x-3">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                {currentProject.name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {currentProject.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {currentProject.total_genealogies || 0} 个族谱
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center space-x-3">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-muted text-muted-foreground">
                <FolderOpen className="h-4 w-4" />
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-muted-foreground">
                暂无选择项目
              </p>
              <p className="text-xs text-muted-foreground/60">
                请先创建或选择一个项目
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}