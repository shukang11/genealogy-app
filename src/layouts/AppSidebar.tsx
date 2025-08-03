/**
 * 应用侧边栏组件
 * 
 * 主导航结构：主导航 + 项目功能（包含族谱功能入口）+ 项目选择
 */

import { useState, useEffect } from 'react';
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom';
import { 
  Home, 
  Settings, 
  FolderOpen
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useProject } from '@/context/ProjectContext';
import { ProjectSelector } from '@/components/ProjectSelector';
import { genealogyPages } from '@/config/genealogy-pages';
import { Genealogy } from '@/types';
import { projectApi } from '@/api';
// import { useTabManager } from '@/hooks/useTabManager';

interface AppSidebarProps {
  onNavigate?: () => void;
}

export function AppSidebar({ onNavigate }: AppSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { genealogyId } = useParams();
  const { currentProject } = useProject();
  // const { openGenealogyPage } = useTabManager();
  const [genealogies, setGenealogies] = useState<Genealogy[]>([]);
  const [selectedGenealogy, setSelectedGenealogy] = useState<Genealogy | null>(null);
  const [isLoadingGenealogies, setIsLoadingGenealogies] = useState(false);

  const handleNavClick = () => {
    onNavigate?.();
  };

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  // 获取项目的族谱列表
  const fetchGenealogies = async () => {
    if (!currentProject) return;

    setIsLoadingGenealogies(true);
    try {
      const result = await projectApi.getGenealogies(currentProject.id);
      setGenealogies(result || []);
    } catch (error) {
      console.error('获取族谱列表失败:', error);
      setGenealogies([]);
    } finally {
      setIsLoadingGenealogies(false);
    }
  };

  useEffect(() => {
    fetchGenealogies();
  }, [currentProject]);

  // 根据URL参数设置当前选中的族谱
  useEffect(() => {
    if (genealogyId && genealogies.length > 0) {
      const foundGenealogy = genealogies.find(g => g.id === genealogyId);
      if (foundGenealogy) {
        setSelectedGenealogy(foundGenealogy);
      }
    }
  }, [genealogyId, genealogies]);

  // 处理族谱选择
  const handleGenealogySelect = (genealogy: Genealogy) => {
    setSelectedGenealogy(genealogy);
    // 导航到族谱的默认页面（人员管理）
    navigate(`/project/${currentProject?.id}/genealogy/${genealogy.id}/persons`);
    handleNavClick();
  };

  // 处理族谱功能页面点击
  const handleGenealogyPageClick = (pagePath: string) => {
    if (selectedGenealogy && currentProject) {
      // 暂时使用简单的导航，不使用TabManager
      const fullPath = `/project/${currentProject.id}/genealogy/${selectedGenealogy.id}/${pagePath}`;
      navigate(fullPath);
      handleNavClick();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* 主功能区域 */}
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

        {/* 项目功能 */}
        {currentProject && (
          <>
            <Separator className="my-4" />
            <div className="space-y-2">
              <h2 className="mb-2 px-3 text-sm font-semibold text-muted-foreground">
                项目功能
              </h2>
              
              {/* 项目概览 */}
              <Button
                variant={isActive(`/project/${currentProject.id}/overview`) ? 'secondary' : 'ghost'}
                className={cn(
                  'w-full justify-start',
                  isActive(`/project/${currentProject.id}/overview`) && 'bg-secondary'
                )}
                asChild
                onClick={handleNavClick}
              >
                <Link to={`/project/${currentProject.id}/overview`}>
                  <FolderOpen className="mr-2 h-4 w-4" />
                  项目概览
                </Link>
              </Button>

              {/* 族谱管理功能入口 */}
              {genealogies.length > 0 && (
                <>
                  <div className="ml-3 mt-3 mb-2">
                    <h3 className="text-xs font-medium text-muted-foreground">
                      族谱管理
                    </h3>
                  </div>

                  {/* 族谱选择 */}
                  <div className="ml-3">
                    <select
                      value={selectedGenealogy?.id || ''}
                      onChange={(e) => {
                        const genealogy = genealogies.find(g => g.id === e.target.value);
                        if (genealogy) {
                          handleGenealogySelect(genealogy);
                        }
                      }}
                      className="w-full px-2 py-1 text-sm border rounded-md bg-background"
                      disabled={isLoadingGenealogies}
                    >
                      <option value="">选择族谱...</option>
                      {genealogies.map((genealogy) => (
                        <option key={genealogy.id} value={genealogy.id}>
                          {genealogy.name || '未命名族谱'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 族谱功能列表 */}
                  {selectedGenealogy && (
                    <div className="ml-3 mt-2 space-y-1">
                      {genealogyPages.map((page) => {
                        const isPageActive = location.pathname.includes(`/${page.path}`);
                        const IconComponent = page.icon;
                        
                        return (
                          <Button
                            key={page.id}
                            variant={isPageActive ? 'secondary' : 'ghost'}
                            size="sm"
                            className={cn(
                              'w-full justify-start text-sm',
                              isPageActive && 'bg-secondary'
                            )}
                            onClick={() => handleGenealogyPageClick(page.path)}
                          >
                            <IconComponent className="mr-2 h-3 w-3" />
                            {page.name}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </ScrollArea>

      {/* 底部：项目选择区域 */}
      <ProjectSelector />
    </div>
  );
}