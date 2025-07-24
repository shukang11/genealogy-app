import React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { MainLayout, AuthLayout } from '@/components/layout'
import { DashboardPage } from '@/pages/DashboardPage'
import { PeoplePage } from '@/pages/PeoplePage'
import { LoginPage } from '@/pages/LoginPage'

function App() {
  return (
    <Router>
      <Routes>
        {/* 认证路由 */}
        <Route path="/auth" element={<AuthLayout />}>
          <Route path="login" element={<LoginPage />} />
        </Route>
        
        {/* 主应用路由 */}
        <Route path="/" element={<MainLayout />}>
          <Route index element={<DashboardPage />} />
          <Route 
            path="people" 
            element={
              <MainLayout breadcrumbs={[{ label: '人员管理' }]}>
                <PeoplePage />
              </MainLayout>
            } 
          />
          <Route 
            path="family-tree" 
            element={
              <MainLayout breadcrumbs={[{ label: '族谱图' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">族谱图</h2>
                  <p className="text-muted-foreground mt-2">等待您的反馈后实现沉浸式布局</p>
                </div>
              </MainLayout>
            } 
          />
          <Route 
            path="events" 
            element={
              <MainLayout breadcrumbs={[{ label: '事件时间线' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">事件时间线</h2>
                  <p className="text-muted-foreground mt-2">正在开发中...</p>
                </div>
              </MainLayout>
            } 
          />
          <Route 
            path="media" 
            element={
              <MainLayout breadcrumbs={[{ label: '媒体库' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">媒体库</h2>
                  <p className="text-muted-foreground mt-2">正在开发中...</p>
                </div>
              </MainLayout>
            } 
          />
          <Route 
            path="search" 
            element={
              <MainLayout breadcrumbs={[{ label: '搜索' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">全局搜索</h2>
                  <p className="text-muted-foreground mt-2">正在开发中...</p>
                </div>
              </MainLayout>
            } 
          />
          <Route 
            path="stats" 
            element={
              <MainLayout breadcrumbs={[{ label: '统计报告' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">统计报告</h2>
                  <p className="text-muted-foreground mt-2">正在开发中...</p>
                </div>
              </MainLayout>
            } 
          />
          <Route 
            path="settings" 
            element={
              <MainLayout breadcrumbs={[{ label: '设置' }]}>
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold">系统设置</h2>
                  <p className="text-muted-foreground mt-2">正在开发中...</p>
                </div>
              </MainLayout>
            } 
          />
        </Route>
      </Routes>
    </Router>
  )
}

export default App