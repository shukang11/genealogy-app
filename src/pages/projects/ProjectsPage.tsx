/**
 * 项目管理首页
 * 
 * 显示所有项目的卡片网格，支持创建、搜索、导入等功能
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjects, useCreateProject } from '../../hooks';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { 
  TreePine, 
  Users, 
  FolderOpen, 
  Plus, 
  Calendar,
  Grid3X3,
  List,
  Search,
  Upload,
  Clock
} from 'lucide-react';
import { ROUTES } from '../../router/types';
import { cn } from '@/lib/utils';

export default function ProjectsPage() {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  
  // 项目创建表单状态
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');

  const { data: projects, isLoading, error, mutate } = useProjects();
  const { trigger: createProject, isMutating: isCreating } = useCreateProject();

  // 过滤项目
  const filteredProjects = projects?.filter(project =>
    project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    project.description?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  // 最近访问的项目
  const recentProjects = projects?.slice(0, 4) || [];

  async function handleCreateProject() {
    if (!projectName.trim()) return;
    
    try {
      await createProject({
        name: projectName.trim(),
        description: projectDescription.trim() || undefined,
      });
      
      // 清空表单并关闭对话框
      setProjectName('');
      setProjectDescription('');
      setIsCreateDialogOpen(false);
      
      // 刷新项目列表
      mutate();
    } catch (error) {
      console.error('项目创建失败:', error);
    }
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">加载项目中...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <div className="p-4 bg-red-50 border border-red-200 rounded-md max-w-md mx-auto">
            <p className="text-red-800">加载失败: {error.message}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 欢迎区域 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          欢迎回来
        </h1>
        <p className="text-gray-600">
          管理您的家族项目，记录传承故事
        </p>
      </div>

      {/* 最近项目 */}
      {recentProjects.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Clock className="w-5 h-5 mr-2 text-gray-500" />
            最近访问
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentProjects.map((project) => (
              <Link
                key={project.id}
                to={ROUTES.PROJECT_OVERVIEW(project.id)}
                className="block group"
              >
                <Card className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-gradient-to-br from-primary-500 to-primary-600 text-white">
                          {project.name.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-gray-900 truncate group-hover:text-primary-600 transition-colors">
                          {project.name}
                        </h3>
                        <div className="flex items-center space-x-2 mt-1">
                          <Badge variant="outline" className="text-xs">
                            {project.genealogy_count}族谱
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {project.total_person_count}人
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* 工具栏 */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <h2 className="text-xl font-semibold text-gray-900">
            所有项目 ({filteredProjects.length})
          </h2>
          
          <div className="flex items-center space-x-1">
            <Button
              variant={viewMode === 'grid' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('grid')}
            >
              <Grid3X3 className="w-4 h-4" />
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('list')}
            >
              <List className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* 搜索框 */}
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="搜索项目..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* 操作按钮 */}
          <Button variant="outline" size="sm">
            <Upload className="w-4 h-4 mr-2" />
            导入
          </Button>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="w-4 h-4 mr-2" />
                新建项目
              </Button>
            </DialogTrigger>
            <DialogContent>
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
                <div className="flex justify-end space-x-2 pt-4">
                  <Button 
                    variant="outline" 
                    onClick={() => setIsCreateDialogOpen(false)}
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
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 项目列表 */}
      {filteredProjects.length === 0 ? (
        <div className="text-center py-12">
          <FolderOpen className="w-16 h-16 mx-auto mb-4 text-gray-300" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {searchQuery ? '没有找到匹配的项目' : '还没有项目'}
          </h3>
          <p className="text-gray-500 mb-6">
            {searchQuery 
              ? '尝试使用其他关键词搜索' 
              : '创建您的第一个家族项目，开始记录家族历史'
            }
          </p>
          {!searchQuery && (
            <Button onClick={() => setIsCreateDialogOpen(true)}>
              <Plus className="w-4 h-4 mr-2" />
              创建第一个项目
            </Button>
          )}
        </div>
      ) : (
        <div className={cn(
          viewMode === 'grid' 
            ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6'
            : 'space-y-4'
        )}>
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              viewMode={viewMode}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// 项目卡片组件
interface ProjectCardProps {
  project: any; // TODO: 使用正确的类型
  viewMode: 'grid' | 'list';
}

function ProjectCard({ project, viewMode }: ProjectCardProps) {
  if (viewMode === 'list') {
    return (
      <Link to={ROUTES.PROJECT_OVERVIEW(project.id)} className="block group">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <Avatar className="h-12 w-12">
                  <AvatarFallback className="bg-gradient-to-br from-primary-500 to-primary-600 text-white text-lg">
                    {project.name.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
                    {project.name}
                  </h3>
                  <p className="text-gray-600 text-sm">
                    {project.description || '暂无描述'}
                  </p>
                  <div className="flex items-center space-x-3 mt-2">
                    <div className="flex items-center text-sm text-gray-500">
                      <TreePine className="w-4 h-4 mr-1 text-green-500" />
                      {project.genealogy_count} 个族谱
                    </div>
                    <div className="flex items-center text-sm text-gray-500">
                      <Users className="w-4 h-4 mr-1 text-blue-500" />
                      {project.total_person_count} 人
                    </div>
                    <div className="flex items-center text-sm text-gray-500">
                      <Calendar className="w-4 h-4 mr-1 text-purple-500" />
                      {new Date(project.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              </div>
              <Button variant="outline" size="sm">
                进入项目
              </Button>
            </div>
          </CardContent>
        </Card>
      </Link>
    );
  }

  return (
    <Link to={ROUTES.PROJECT_OVERVIEW(project.id)} className="block group">
      <Card className="hover:shadow-lg transition-shadow h-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <Avatar className="h-12 w-12">
              <AvatarFallback className="bg-gradient-to-br from-primary-500 to-primary-600 text-white text-lg">
                {project.name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <Badge variant="outline" className="text-xs">
              {new Date(project.created_at).toLocaleDateString()}
            </Badge>
          </div>
          <CardTitle className="text-lg group-hover:text-primary-600 transition-colors">
            {project.name}
          </CardTitle>
          <CardDescription className="line-clamp-2">
            {project.description || '暂无描述'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center text-gray-600">
                <TreePine className="w-4 h-4 mr-1 text-green-500" />
                {project.genealogy_count} 个族谱
              </div>
              <div className="flex items-center text-gray-600">
                <Users className="w-4 h-4 mr-1 text-blue-500" />
                {project.total_person_count} 人
              </div>
            </div>
            
            <div className="pt-2 border-t border-gray-100">
              <Button variant="ghost" size="sm" className="w-full group-hover:bg-primary-50 group-hover:text-primary-700">
                进入项目
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}