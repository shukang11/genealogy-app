import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { 
  Home, 
  Users, 
  GitBranch, 
  Calendar, 
  Image, 
  Search, 
  Settings,
  BarChart3
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

const navigation = [
  {
    name: '总览',
    href: '/',
    icon: Home,
    description: '查看整体统计和概览'
  },
  {
    name: '人员管理',
    href: '/people',
    icon: Users,
    description: '管理家族成员信息'
  },
  {
    name: '族谱图',
    href: '/family-tree',
    icon: GitBranch,
    description: '查看家族关系图'
  },
  {
    name: '事件时间线',
    href: '/events',
    icon: Calendar,
    description: '记录重要事件'
  },
  {
    name: '媒体库',
    href: '/media',
    icon: Image,
    description: '管理照片和文档'
  },
  {
    name: '搜索',
    href: '/search',
    icon: Search,
    description: '全局搜索功能'
  }
]

const secondaryNavigation = [
  {
    name: '统计报告',
    href: '/stats',
    icon: BarChart3,
    description: '查看统计报告'
  },
  {
    name: '设置',
    href: '/settings',
    icon: Settings,
    description: '系统设置'
  }
]

interface SidebarProps {
  className?: string
}

export function Sidebar({ className }: SidebarProps) {
  const location = useLocation()

  return (
    <div className={cn("pb-12", className)}>
      <div className="space-y-4 py-4">
        {/* Logo区域 */}
        <div className="px-3 py-2">
          <div className="flex items-center">
            <GitBranch className="h-6 w-6 text-primary" />
            <h2 className="ml-2 text-lg font-semibold tracking-tight">
              族谱管理
            </h2>
          </div>
        </div>
        
        {/* 主导航 */}
        <div className="px-3 py-2">
          <div className="space-y-1">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href
              return (
                <Button
                  key={item.name}
                  variant={isActive ? "secondary" : "ghost"}
                  className={cn(
                    "w-full justify-start",
                    isActive && "bg-muted"
                  )}
                  asChild
                >
                  <Link to={item.href}>
                    <item.icon className="mr-2 h-4 w-4" />
                    {item.name}
                  </Link>
                </Button>
              )
            })}
          </div>
        </div>
        
        <Separator className="mx-3" />
        
        {/* 辅助导航 */}
        <div className="px-3 py-2">
          <div className="space-y-1">
            {secondaryNavigation.map((item) => {
              const isActive = location.pathname === item.href
              return (
                <Button
                  key={item.name}
                  variant={isActive ? "secondary" : "ghost"}
                  className={cn(
                    "w-full justify-start",
                    isActive && "bg-muted"
                  )}
                  asChild
                >
                  <Link to={item.href}>
                    <item.icon className="mr-2 h-4 w-4" />
                    {item.name}
                  </Link>
                </Button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}