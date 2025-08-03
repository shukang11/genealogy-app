/**
 * 项目概览页面
 * 显示项目基本信息、统计数据、族谱列表等
 */

import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  TreePine, 
  Users, 
  Calendar, 
  Plus,
  Settings,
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
import { useProject } from '@/context/ProjectContext';
import { genealogyApi } from '@/api';
import { Genealogy } from '@/types';

export default function ProjectOverviewPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { currentProject } = useProject();
  const [genealogies, setGenealogies] = useState<Genealogy[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [genealogyName, setGenealogyName] = useState('');
  const [genealogyDescription, setGenealogyDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // 获取族谱列表
  const fetchGenealogies = async () => {
    if (!projectId) return;
    
    try {
      setIsLoading(true);
      const result = await genealogyApi.getByProject(projectId);
      setGenealogies(result || []);
    } catch (error) {
      console.error('获取族谱列表失败:', error);
      setGenealogies([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGenealogies();
  }, [projectId]);

  // 创建族谱
  const handleCreateGenealogy = async () => {
    if (!genealogyName.trim() || !projectId) return;

    setIsCreating(true);
    try {
      const result = await genealogyApi.create(projectId, {
        name: genealogyName.trim(),
        description: genealogyDescription.trim() || undefined
      });
      
      console.log('族谱创建成功:', result);
      
      // 清空表单并关闭对话框
      setGenealogyName('');
      setGenealogyDescription('');
      setIsCreateDialogOpen(false);
      
      // 刷新族谱列表
      await fetchGenealogies();
    } catch (error) {
      console.error('创建族谱失败:', error);
    } finally {
      setIsCreating(false);
    }
  };

  if (!currentProject) {
    return (
      <div className="p-8">
        <div className="text-center py-12">
          <TreePine className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">
            未选择项目
          </h3>
          <p className="text-muted-foreground mb-6">
            请先选择一个项目来查看详情
          </p>
          <Button asChild>
            <Link to="/projects">返回项目列表</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 项目标题和操作 */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">
            {currentProject.name}
          </h1>
          {currentProject.description && (
            <p className="text-muted-foreground mt-2">
              {currentProject.description}
            </p>
          )}
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4 mr-2" />
            项目设置
          </Button>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-blue-700">族谱总数</CardTitle>
            <div className="p-2 bg-blue-500/10 rounded-full">
              <TreePine className="h-4 w-4 text-blue-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-900">
              {currentProject.total_genealogies || 0}
            </div>
            <p className="text-xs text-blue-600 mt-1">
              管理的族谱分支
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-green-700">总人数</CardTitle>
            <div className="p-2 bg-green-500/10 rounded-full">
              <Users className="h-4 w-4 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-900">
              {currentProject.total_persons || 0}
            </div>
            <p className="text-xs text-green-600 mt-1">
              记录的家族成员
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-purple-700">家庭数量</CardTitle>
            <div className="p-2 bg-purple-500/10 rounded-full">
              <Users className="h-4 w-4 text-purple-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900">
              {currentProject.total_families || 0}
            </div>
            <p className="text-xs text-purple-600 mt-1">
              建立的家庭关系
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-orange-700">事件记录</CardTitle>
            <div className="p-2 bg-orange-500/10 rounded-full">
              <Calendar className="h-4 w-4 text-orange-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-900">
              {currentProject.total_events || 0}
            </div>
            <p className="text-xs text-orange-600 mt-1">
              重要时间节点
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 族谱管理区域 */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-foreground">族谱管理</h2>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                创建族谱
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>创建新族谱</DialogTitle>
                <DialogDescription>
                  在项目中创建一个新的族谱，开始记录家族关系
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="genealogy-name">族谱名称 *</Label>
                  <Input
                    id="genealogy-name"
                    value={genealogyName}
                    onChange={(e) => setGenealogyName(e.target.value)}
                    placeholder="例如：主族谱、北京分支"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="genealogy-description">族谱描述</Label>
                  <Textarea
                    id="genealogy-description"
                    value={genealogyDescription}
                    onChange={(e) => setGenealogyDescription(e.target.value)}
                    placeholder="简单描述这个族谱的用途和范围..."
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
                  onClick={handleCreateGenealogy}
                  disabled={!genealogyName.trim() || isCreating}
                >
                  {isCreating ? '创建中...' : '创建族谱'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* 族谱列表 */}
        {isLoading ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                <p className="text-muted-foreground">加载族谱中...</p>
              </div>
            </CardContent>
          </Card>
        ) : genealogies.length === 0 ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <TreePine className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-foreground mb-2">
                  还没有族谱
                </h3>
                <p className="text-muted-foreground mb-6">
                  创建您的第一个族谱，开始记录家族关系
                </p>
                <Button onClick={() => setIsCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  创建第一个族谱
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {genealogies.map((genealogy) => (
              <Card 
                key={genealogy.id} 
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => {
                  // 导航到族谱人员管理页面
                  navigate(`/project/${projectId}/genealogy/${genealogy.id}/persons`);
                }}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start space-x-3">
                    <div className="p-2 bg-green-500/10 rounded-md">
                      <TreePine className="h-5 w-5 text-green-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base truncate">{genealogy.name}</CardTitle>
                      {genealogy.description && (
                        <CardDescription className="line-clamp-2 mt-1">
                          {genealogy.description}
                        </CardDescription>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <div className="flex items-center space-x-4">
                      <span>{genealogy.total_persons || 0} 人</span>
                      <span>{genealogy.total_families || 0} 家庭</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(genealogy.updated_at).toLocaleDateString()}</span>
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