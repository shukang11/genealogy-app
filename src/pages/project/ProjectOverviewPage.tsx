/**
 * 项目概览页面
 * 
 * 显示项目的统计信息、最近活动等
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TreePine, Users, Heart, Calendar, Plus, BarChart3 } from 'lucide-react';
import { useRouteInfo } from '../../router/utils';
import { useProject } from '../../hooks';

export default function ProjectOverviewPage() {
  const { projectId } = useRouteInfo();
  const { data: project, isLoading } = useProject(projectId || null);

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto mb-4"></div>
        <p className="text-gray-500">加载项目信息...</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">项目不存在或加载失败</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 项目信息卡片 */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-2xl">{project.name}</CardTitle>
              <CardDescription className="mt-2">
                {project.description || '暂无项目描述'}
              </CardDescription>
            </div>
            <Badge variant="outline">
              创建于 {new Date(project.created_at).toLocaleDateString()}
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {/* 统计概览 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <TreePine className="w-8 h-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">族谱数量</p>
                <p className="text-2xl font-bold text-gray-900">{project.genealogy_count}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Users className="w-8 h-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">总人数</p>
                <p className="text-2xl font-bold text-gray-900">{project.total_person_count}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Heart className="w-8 h-8 text-red-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">家庭数</p>
                <p className="text-2xl font-bold text-gray-900">{project.total_family_count}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Calendar className="w-8 h-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">事件数</p>
                <p className="text-2xl font-bold text-gray-900">{project.total_event_count}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 快捷操作 */}
      <Card>
        <CardHeader>
          <CardTitle>快捷操作</CardTitle>
          <CardDescription>常用功能的快速入口</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Button variant="outline" className="h-20 flex-col space-y-2">
              <Plus className="w-6 h-6" />
              <span>添加人员</span>
            </Button>
            <Button variant="outline" className="h-20 flex-col space-y-2">
              <TreePine className="w-6 h-6" />
              <span>创建族谱</span>
            </Button>
            <Button variant="outline" className="h-20 flex-col space-y-2">
              <BarChart3 className="w-6 h-6" />
              <span>生成报告</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 最近活动 */}
      <Card>
        <CardHeader>
          <CardTitle>最近活动</CardTitle>
          <CardDescription>项目中的最新动态</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center space-x-4 p-3 bg-gray-50 rounded-md">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <div className="flex-1">
                <p className="text-sm font-medium">项目创建成功</p>
                <p className="text-xs text-gray-500">
                  {new Date(project.created_at).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="text-center py-4 text-gray-500">
              <p className="text-sm">暂无更多活动记录</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}