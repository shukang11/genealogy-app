/**
 * 应用侧边栏组件
 * 
 * 新设计：完全聚焦族谱功能
 * 顶部族谱选择器 + 功能导航菜单
 */

import { useEffect } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { 
  Users,
  TreePine,
  Home,
  Calendar,
  ImageIcon,
  BarChart3,
  Settings,
  Upload,
  Download,
  RefreshCw,
  ChevronDown,
  BookOpen
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useGenealogies } from '@/hooks/useGenealogies';
import { useCurrentProject, useCurrentGenealogy, useAppStore } from '@/store';

interface AppSidebarProps {
  onNavigate?: () => void;
}

// 族谱功能页面配置
const genealogyPages = [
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

export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { genealogyId } = useParams();
  const currentProject = useCurrentProject();
  const currentGenealogy = useCurrentGenealogy();
  const { setCurrentGenealogy } = useAppStore();
  const { data: genealogies = [], isLoading: isLoadingGenealogies } = useGenealogies(currentProject?.id || null);

  const handleNavClick = () => {
    onNavigate?.();
  };

  const isActive = (path: string) => {
    return location.pathname.includes(`/${path}`);
  };

  // 当URL中的genealogyId改变时，同步当前族谱
  useEffect(() => {
    if (genealogyId && genealogies.length > 0) {
      const foundGenealogy = genealogies.find(g => g.id === genealogyId);
      if (foundGenealogy && foundGenealogy.id !== currentGenealogy?.id) {
        setCurrentGenealogy(foundGenealogy);
        // 保存到localStorage
        localStorage.setItem(`currentGenealogy_${currentProject?.id}`, foundGenealogy.id);
      }
    }
  }, [genealogyId, genealogies, currentGenealogy, setCurrentGenealogy, currentProject?.id]);

  // 处理族谱选择
  const handleGenealogySelect = (genealogy: typeof currentGenealogy) => {
    if (genealogy && currentProject) {
      setCurrentGenealogy(genealogy);
      // 保存到localStorage
      localStorage.setItem(`currentGenealogy_${currentProject.id}`, genealogy.id);
      navigate(`/project/${currentProject.id}/genealogy/${genealogy.id}/persons`);
      handleNavClick();
    }
  };

  // 处理族谱功能页面点击
  const handlePageClick = (pagePath: string) => {
    if (currentGenealogy && currentProject) {
      const fullPath = `/project/${currentProject.id}/genealogy/${currentGenealogy.id}/${pagePath}`;
      navigate(fullPath);
      handleNavClick();
    }
  };

  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {/* 族谱选择器 */}
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-muted-foreground px-2">
              当前族谱
            </h3>
            {isLoadingGenealogies ? (
              <Button variant="outline" className="w-full justify-between" disabled>
                <div className="flex items-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b border-current"></div>
                  <span>加载族谱...</span>
                </div>
              </Button>
            ) : genealogies.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    variant="outline" 
                    className="w-full justify-between"
                  >
                    <div className="flex items-center space-x-2">
                      <BookOpen className="h-4 w-4" />
                      <span className="truncate">
                        {currentGenealogy?.name || '选择族谱...'}
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[240px]">
                  <div className="px-2 py-1.5 text-sm font-medium text-muted-foreground">
                    选择族谱
                  </div>
                  <DropdownMenuSeparator />
                  {genealogies.map((genealogy) => (
                    <DropdownMenuItem 
                      key={genealogy.id}
                      onClick={() => handleGenealogySelect(genealogy)}
                      className={currentGenealogy?.id === genealogy.id ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col w-full">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{genealogy.name || '未命名族谱'}</span>
                          {genealogy.is_main && (
                            <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                              主谱
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          族谱信息
                        </div>
                        {genealogy.description && (
                          <div className="text-xs text-muted-foreground mt-1 truncate">
                            {genealogy.description}
                          </div>
                        )}
                      </div>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-center text-muted-foreground">
                    + 创建新族谱
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="text-center py-4 text-sm text-muted-foreground">
                <div className="mb-2">暂无族谱</div>
                <Button variant="outline" size="sm" className="text-xs">
                  + 创建族谱
                </Button>
              </div>
            )}
          </div>

          {/* 族谱功能菜单 */}
          {currentGenealogy && (
            <>
              <Separator />
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground px-2">
                  族谱功能
                </h3>
                <div className="space-y-1">
                  {genealogyPages.map((page) => {
                    const IconComponent = page.icon;
                    const isPageActive = isActive(page.path);
                    
                    return (
                      <Button
                        key={page.id}
                        variant={isPageActive ? 'secondary' : 'ghost'}
                        className={cn(
                          'w-full justify-start text-sm h-9',
                          isPageActive && 'bg-secondary font-medium'
                        )}
                        onClick={() => handlePageClick(page.path)}
                      >
                        <IconComponent className="mr-3 h-4 w-4" />
                        {page.name}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <Separator />
              
              {/* 数据操作 */}
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground px-2">
                  数据操作
                </h3>
                <div className="space-y-1">
                  <Button variant="ghost" className="w-full justify-start text-sm h-9">
                    <Upload className="mr-3 h-4 w-4" />
                    导入数据
                  </Button>
                  <Button variant="ghost" className="w-full justify-start text-sm h-9">
                    <Download className="mr-3 h-4 w-4" />
                    导出数据
                  </Button>
                  <Button variant="ghost" className="w-full justify-start text-sm h-9">
                    <RefreshCw className="mr-3 h-4 w-4" />
                    同步备份
                  </Button>
                </div>
              </div>

              <Separator />
              
              {/* 族谱设置 */}
              <div className="space-y-1">
                <Button variant="ghost" className="w-full justify-start text-sm h-9">
                  <Settings className="mr-3 h-4 w-4" />
                  族谱设置
                </Button>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}