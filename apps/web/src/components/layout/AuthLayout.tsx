import React from 'react'
import { Outlet } from 'react-router-dom'
import { GitBranch } from 'lucide-react'

interface AuthLayoutProps {
  children?: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-background flex">
      {/* 左侧背景区域 */}
      <div className="hidden lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:px-12 xl:px-24">
        <div className="mx-auto max-w-xl">
          <div className="flex items-center mb-8">
            <GitBranch className="h-8 w-8 text-primary" />
            <h1 className="ml-3 text-2xl font-bold tracking-tight">
              族谱管理系统
            </h1>
          </div>
          
          <div className="space-y-6 text-muted-foreground">
            <p className="text-lg">
              记录您的家族历史，传承珍贵的家族记忆
            </p>
            
            <div className="space-y-4">
              <div className="flex items-center space-x-3">
                <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full"></div>
                <span>管理家族成员信息和关系</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full"></div>
                <span>可视化展示家族族谱图</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full"></div>
                <span>记录重要事件和时间线</span>
              </div>
              <div className="flex items-center space-x-3">
                <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full"></div>
                <span>保存珍贵的家族照片和文档</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* 右侧表单区域 */}
      <div className="flex-1 lg:flex-shrink-0 lg:max-w-md xl:max-w-lg">
        <div className="min-h-screen flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-8">
          {/* 移动端Logo */}
          <div className="lg:hidden mb-8">
            <div className="flex items-center justify-center">
              <GitBranch className="h-8 w-8 text-primary" />
              <h1 className="ml-3 text-xl font-bold tracking-tight">
                族谱管理
              </h1>
            </div>
          </div>
          
          {/* 表单内容 */}
          <div className="w-full max-w-sm mx-auto">
            {children || <Outlet />}
          </div>
          
          {/* 底部信息 */}
          <div className="mt-8 text-center text-sm text-muted-foreground">
            <p>© 2024 族谱管理系统. 保护您的家族隐私.</p>
          </div>
        </div>
      </div>
    </div>
  )
}