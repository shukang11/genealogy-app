/**
 * 项目选择器组件
 * 
 * 用于在侧边栏底部显示当前项目和切换项目
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useProject } from '@/context/ProjectContext';
import { projectApi } from '@/api';
import { Project } from '@/types';

interface ProjectSelectorProps {
  className?: string;
}

export function ProjectSelector({ className }: ProjectSelectorProps) {
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProject();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // 获取项目列表
  const fetchProjects = async () => {
    setIsLoading(true);
    try {
      const result = await projectApi.getAll();
      setProjects(result || []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
      setProjects([]);
    } finally {
      setIsLoading(false);
    }
  };

  // 处理对话框打开
  const handleDialogOpen = () => {
    setIsDialogOpen(true);
    fetchProjects();
  };

  // 处理项目选择
  const handleProjectSelect = (project: Project) => {
    setCurrentProject(project);
    setIsDialogOpen(false);
    // 导航到项目概览页面
    navigate(`/project/${project.id}/overview`);
  };

  // 导航到项目列表页面
  const handleGoToProjects = () => {
    navigate('/projects');
    setIsDialogOpen(false);
  };

  // 获取项目显示名称
  const getProjectDisplayName = (project: Project) => {
    return project.name || '未命名项目';
  };

  // 获取项目首字母作为头像
  const getProjectInitial = (project: Project) => {
    const name = getProjectDisplayName(project);
    return name.charAt(0).toUpperCase();
  };

  // 格式化最后打开时间
  const formatLastOpened = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) return '今天';
    if (diffDays === 2) return '昨天';
    if (diffDays <= 7) return `${diffDays} 天前`;
    return date.toLocaleDateString();
  };

  return (
    <div className={cn('border-t p-4', className)}>
      {currentProject ? (
        <div className="space-y-3">
          {/* 当前项目信息 */}
          <div className="flex items-center space-x-3">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                {getProjectInitial(currentProject)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {getProjectDisplayName(currentProject)}
              </p>
              <p className="text-xs text-muted-foreground">
                {currentProject.total_genealogies || currentProject.genealogy_count || 0} 个族谱
              </p>
            </div>
          </div>

          {/* 操作按钮 */}
          <div className="flex space-x-2">
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={handleDialogOpen}
                >
                  切换项目
                </Button>
              </DialogTrigger>

              <DialogContent className="sm:max-w-[500px] max-h-[600px]">
                <DialogHeader>
                  <DialogTitle>选择项目</DialogTitle>
                  <DialogDescription>
                    选择要切换到的项目，或创建新项目
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  {/* 快捷操作 */}
                  <div className="flex space-x-2">
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={handleGoToProjects}
                      className="flex-1"
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      管理所有项目
                    </Button>
                  </div>

                  {/* 项目列表 */}
                  <ScrollArea className="h-[400px]">
                    {isLoading ? (
                      <div className="flex items-center justify-center h-32">
                        <div className="text-sm text-muted-foreground">加载中...</div>
                      </div>
                    ) : projects.length === 0 ? (
                      <div className="flex items-center justify-center h-32">
                        <div className="text-center">
                          <FolderOpen className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                          <div className="text-sm text-muted-foreground">暂无项目</div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {projects.map((project) => {
                          const isCurrentProject = currentProject?.id === project.id;
                          
                          return (
                            <Card
                              key={project.id}
                              className={cn(
                                'cursor-pointer hover:bg-muted/50 transition-colors',
                                isCurrentProject && 'bg-primary/5 border-primary/20'
                              )}
                              onClick={() => handleProjectSelect(project)}
                            >
                              <CardContent className="flex items-center space-x-3 p-3">
                                <Avatar className="h-10 w-10">
                                  <AvatarFallback className="bg-primary/10 text-primary font-medium">
                                    {getProjectInitial(project)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center space-x-2">
                                    <p className="text-sm font-medium text-foreground truncate">
                                      {getProjectDisplayName(project)}
                                    </p>
                                    {isCurrentProject && (
                                      <Badge variant="secondary" className="text-xs">
                                        当前
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                                    <span>{project.total_genealogies || project.genealogy_count || 0} 个族谱</span>
                                    <span>·</span>
                                    <span>{formatLastOpened(project.last_opened_at || project.last_opened || project.created_at)}</span>
                                  </div>
                                  {project.description && (
                                    <p className="text-xs text-muted-foreground truncate mt-1">
                                      {project.description}
                                    </p>
                                  )}
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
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
                请先创建或选择项目
              </p>
            </div>
          </div>
          
          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs"
            onClick={handleGoToProjects}
          >
            选择项目
          </Button>
        </div>
      )}
    </div>
  );
}