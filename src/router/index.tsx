/**
 * 应用路由配置
 * 
 * 新设计的路由架构：工作区概念 + 族谱功能页面
 */

import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { DefaultWorkspaceRedirect } from '../components/DefaultWorkspaceRedirect';

// 临时占位组件
function PlaceholderPage({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center max-w-md">
        <h1 className="text-3xl font-bold mb-4 text-foreground">{title}</h1>
        <p className="text-muted-foreground mb-6">
          {description || '页面正在重新构建中...'}
        </p>
        <div className="inline-block px-4 py-2 bg-muted rounded-lg text-sm">
          🚧 开发中
        </div>
      </div>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      // 默认重定向到当前工作区/族谱
      {
        index: true,
        element: <DefaultWorkspaceRedirect />,
      },
      
      // 工作区管理页面
      {
        path: 'projects',
        element: <PlaceholderPage 
          title="工作区管理" 
          description="创建和管理您的家族工作区，每个工作区可以包含多个族谱分支。"
        />,
      },
      
      // 应用设置页面
      {
        path: 'settings',
        element: <PlaceholderPage 
          title="应用设置" 
          description="配置应用偏好、数据备份、主题样式等全局设置。"
        />,
      },
      
      // 工作区内部页面
      {
        path: 'project/:projectId',
        children: [
          // 工作区默认页面（重定向到第一个族谱的人员管理）
          {
            index: true,
            element: <PlaceholderPage 
              title="工作区概览" 
              description="显示当前工作区的族谱列表和统计信息。"
            />,
          },
          
          // 族谱功能页面
          {
            path: 'genealogy/:genealogyId',
            children: [
              // 族谱默认页面
              {
                index: true,
                element: <Navigate to="persons" replace />,
              },
              
              // 人员管理
              {
                path: 'persons',
                element: <PlaceholderPage 
                  title="人员管理" 
                  description="录入和管理家族成员的详细信息，包括基本资料、生平事迹等。"
                />,
              },
              
              // 族谱树图
              {
                path: 'tree',
                element: <PlaceholderPage 
                  title="族谱树图" 
                  description="以可视化方式展示家族关系树，支持多种布局和交互操作。"
                />,
              },
              
              // 家庭管理
              {
                path: 'families',
                element: <PlaceholderPage 
                  title="家庭管理" 
                  description="管理家庭单位，记录婚姻关系和家庭成员组成。"
                />,
              },
              
              // 事件管理
              {
                path: 'events',
                element: <PlaceholderPage 
                  title="事件管理" 
                  description="记录重要的家族事件，如出生、婚姻、搬迁、去世等重要时间节点。"
                />,
              },
              
              // 媒体管理
              {
                path: 'media',
                element: <PlaceholderPage 
                  title="媒体管理" 
                  description="管理家族照片、文档、音频和视频等珍贵媒体资料。"
                />,
              },
              
              // 统计分析
              {
                path: 'statistics',
                element: <PlaceholderPage 
                  title="统计分析" 
                  description="分析家族数据，生成人口统计、地域分布、年龄结构等报表。"
                />,
              },
            ],
          },
        ],
      },
    ],
  },
  
  // 404 页面
  {
    path: '*',
    element: <Navigate to="/projects" replace />,
  },
]);