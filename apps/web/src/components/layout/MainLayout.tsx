import React, { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { PageBreadcrumb, type BreadcrumbItem } from './PageBreadcrumb'
import { cn } from '@/lib/utils'

interface MainLayoutProps {
  breadcrumbs?: BreadcrumbItem[]
  children?: React.ReactNode
}

export function MainLayout({ breadcrumbs, children }: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="min-h-screen bg-background font-sans antialiased">
      <div className="relative flex min-h-screen">
        {/* 桌面端侧边栏 */}
        <div className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0">
          <div className="flex-1 flex flex-col min-h-0 border-r bg-background">
            <Sidebar />
          </div>
        </div>

        {/* 移动端侧边栏遮罩 */}
        {sidebarOpen && (
          <div 
            className="fixed inset-0 z-40 md:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <div className="fixed inset-0 bg-black/50" />
          </div>
        )}

        {/* 移动端侧边栏 */}
        <div className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-background border-r transform transition-transform duration-200 ease-in-out md:hidden",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}>
          <Sidebar />
        </div>

        {/* 主内容区域 */}
        <div className="flex-1 md:pl-64">
          <Header onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />
          
          {/* 面包屑导航 */}
          {breadcrumbs && breadcrumbs.length > 0 && (
            <div className="border-b bg-background/95">
              <div className="container py-3">
                <PageBreadcrumb items={breadcrumbs} />
              </div>
            </div>
          )}
          
          {/* 页面内容 */}
          <main className="flex-1">
            <div className="container py-6">
              {children || <Outlet />}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}