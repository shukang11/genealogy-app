/**
 * 应用路由配置
 * 
 * 基于 React Router v7 的嵌套路由架构
 * 支持三层路由：应用级 -> 项目级 -> 族谱级
 */

import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { ProjectLayout } from '../layouts/ProjectLayout';
import { GenealogyLayout } from '../layouts/GenealogyLayout';

// 延迟加载页面组件
import { lazy } from 'react';

// === 应用级页面 ===
const ProjectsPage = lazy(() => import('../pages/projects/ProjectsPage'));
const SettingsPage = lazy(() => import('../pages/settings/SettingsPage'));

// === 项目级页面 ===
const ProjectOverviewPage = lazy(() => import('../pages/project/ProjectOverviewPage'));
const GenealogyManagePage = lazy(() => import('../pages/project/GenealogyManagePage'));

// === 族谱级页面 ===
const PersonsPage = lazy(() => import('../pages/genealogy/PersonsPage'));
const AddPersonPage = lazy(() => import('../pages/genealogy/AddPersonPage'));
const EditPersonPage = lazy(() => import('../pages/genealogy/EditPersonPage'));
const TreePage = lazy(() => import('../pages/genealogy/TreePage'));
const FamiliesPage = lazy(() => import('../pages/genealogy/FamiliesPage'));
const EventsPage = lazy(() => import('../pages/genealogy/EventsPage'));
const MediaPage = lazy(() => import('../pages/genealogy/MediaPage'));
const StatisticsPage = lazy(() => import('../pages/genealogy/StatisticsPage'));

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      // 默认重定向到项目管理页面
      {
        index: true,
        element: <Navigate to="/projects" replace />,
      },
      
      // === 应用级路由 ===
      {
        path: 'projects',
        element: <ProjectsPage />,
      },
      {
        path: 'settings',
        element: <SettingsPage />,
      },
      
      // === 项目级路由 ===
      {
        path: 'project/:projectId',
        element: <ProjectLayout />,
        children: [
          // 默认重定向到项目概览
          {
            index: true,
            element: <Navigate to="overview" replace />,
          },
          {
            path: 'overview',
            element: <ProjectOverviewPage />,
          },
          {
            path: 'genealogies',
            element: <GenealogyManagePage />,
          },
          
          // === 族谱级路由 ===
          {
            path: 'genealogy/:genealogyId',
            element: <GenealogyLayout />,
            children: [
              // 默认重定向到人员管理
              {
                index: true,
                element: <Navigate to="persons" replace />,
              },
              {
                path: 'persons',
                element: <PersonsPage />,
              },
              {
                path: 'persons/add',
                element: <AddPersonPage />,
              },
              {
                path: 'persons/:personId/edit',
                element: <EditPersonPage />,
              },
              {
                path: 'tree',
                element: <TreePage />,
              },
              {
                path: 'families',
                element: <FamiliesPage />,
              },
              {
                path: 'events',
                element: <EventsPage />,
              },
              {
                path: 'media',
                element: <MediaPage />,
              },
              {
                path: 'statistics',
                element: <StatisticsPage />,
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