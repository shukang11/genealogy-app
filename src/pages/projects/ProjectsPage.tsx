/**
 * 项目管理页面
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  TreePine, 
  FolderPlus, 
  Upload, 
  Grid3X3, 
  List,
  Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '@/components/ui/dialog';
import { invoke } from '@tauri-apps/api/core';
import { useProject } from '@/context/ProjectContext';
import type { Project } from '@/types';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { selectProject } = useProject();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // 获取项目列表
  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const result = await invoke<Project[]>('find_all_projects');
      setProjects(result || []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
      setProjects([]);
    } finally {
      setIsLoading(false);
    }
  };

  // 组件挂载时获取项目列表
  useEffect(() => {
    fetchProjects();
  }, []);

  const handleCreateProject = async () => {
    if (!projectName.trim()) return;

    setIsCreating(true);
    try {
      // 调用Tauri命令创建项目
      const result = await invoke('create_project', {
        input: {
          name: projectName.trim(),
          description: projectDescription.trim() || null
        }
      });
      
      console.log('项目创建成功:', result);
      
      // 清空表单并关闭对话框
      setProjectName('');
      setProjectDescription('');
      setIsCreateDialogOpen(false);
      
      // 刷新项目列表
      await fetchProjects();
    } catch (error) {
      console.error('创建项目失败:', error);
      // TODO: 显示错误提示
    } finally {
      setIsCreating(false);
    }
  };

  // 处理项目点击
  const handleProjectClick = (project: Project) => {
    selectProject(project);
    // 跳转到项目概览页面
    navigate(`/project/${project.id}/overview`);
  };
  return (
    <div className="container mx-auto px-4 py-8">
      {/* 欢迎区域 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">
          欢迎回来
        </h1>
        <p className="text-muted-foreground">
          管理您的家族项目，记录传承故事
        </p>
      </div>

      {/* 快速操作区域 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardHeader className="pb-3">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-primary/10 rounded-md">
                    <FolderPlus className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">创建新项目</CardTitle>
                    <CardDescription>开始一个新的家族项目</CardDescription>
                  </div>
                </div>
              </CardHeader>
            </Card>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>创建新项目</DialogTitle>
              <DialogDescription>
                创建一个新的家族项目，开始记录您的家族故事
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="project-name">项目名称 *</Label>
                <Input
                  id="project-name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="例如：张氏家族"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="project-description">项目描述</Label>
                <Textarea
                  id="project-description"
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="简单描述这个族谱项目的背景和目标..."
                  rows={3}
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2">
              <Button 
                variant="outline" 
                onClick={() => setIsCreateDialogOpen(false)}
                disabled={isCreating}
              >
                取消
              </Button>
              <Button 
                onClick={handleCreateProject}
                disabled={!projectName.trim() || isCreating}
              >
                {isCreating ? '创建中...' : '创建项目'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="pb-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-blue-500/10 rounded-md">
                <Upload className="h-6 w-6 text-blue-500" />
              </div>
              <div>
                <CardTitle className="text-lg">导入数据</CardTitle>
                <CardDescription>从其他格式导入族谱数据</CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Card className="hover:shadow-md transition-shadow cursor-pointer">
          <CardHeader className="pb-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-green-500/10 rounded-md">
                <TreePine className="h-6 w-6 text-green-500" />
              </div>
              <div>
                <CardTitle className="text-lg">查看示例</CardTitle>
                <CardDescription>了解如何使用族谱应用</CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>
      </div>

      {/* 项目列表区域 */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-foreground">我的项目</h2>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm">
              <Grid3X3 className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm">
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* 项目列表内容 */}
        {isLoading ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                <p className="text-muted-foreground">加载项目中...</p>
              </div>
            </CardContent>
          </Card>
        ) : projects.length === 0 ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <TreePine className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">
                  还没有项目
                </h3>
                <p className="text-muted-foreground mb-6">
                  创建您的第一个家族项目，开始记录家族历史
                </p>
                <Button onClick={() => setIsCreateDialogOpen(true)}>
                  <FolderPlus className="h-4 w-4 mr-2" />
                  创建第一个项目
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <Card 
                key={project.id} 
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => handleProjectClick(project)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start space-x-3">
                    <div className="p-2 bg-primary/10 rounded-md">
                      <TreePine className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base truncate">{project.name}</CardTitle>
                      {project.description && (
                        <CardDescription className="line-clamp-2 mt-1">
                          {project.description}
                        </CardDescription>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <div className="flex items-center space-x-4">
                      <span>{project.genealogy_count || 0} 个族谱</span>
                      <span>{project.total_persons || 0} 人</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(project.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}