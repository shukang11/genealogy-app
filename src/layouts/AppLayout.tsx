/**
 * 主应用布局组件
 * 
 * 新设计：顶部导航 + 侧边栏 + 主内容区
 * 支持响应式设计
 */

import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { useAppInitialization } from '@/hooks/useAppInitialization';

export function AppLayout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  
  // 应用初始化
  const { isInitialized, initError } = useAppInitialization();

  // 检测移动端
  useEffect(() => {
    const checkIsMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkIsMobile();
    window.addEventListener('resize', checkIsMobile);
    return () => window.removeEventListener('resize', checkIsMobile);
  }, []);

  // 判断是否需要显示侧边栏（只在工作区内部页面显示）
  const shouldShowSidebar = location.pathname.startsWith('/project/');

  // 如果初始化失败，显示错误信息
  if (initError) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-md">
          <h1 className="text-2xl font-bold mb-4 text-destructive">初始化失败</h1>
          <p className="text-muted-foreground mb-4">{initError}</p>
          <button 
            onClick={() => window.location.reload()} 
            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }

  // 如果尚未初始化完成，显示加载状态
  if (!isInitialized) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">正在初始化应用...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <AppHeader 
        onMenuClick={() => setSidebarOpen(true)}
        showMenuButton={isMobile && shouldShowSidebar}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Desktop Sidebar - 只在工作区内显示 */}
        {!isMobile && shouldShowSidebar && (
          <div className="w-60 border-r bg-muted/5">
            <AppSidebar />
          </div>
        )}

        {/* Mobile Sidebar */}
        {isMobile && shouldShowSidebar && (
          <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <SheetContent side="left" className="w-60 p-0">
              <AppSidebar onNavigate={() => setSidebarOpen(false)} />
            </SheetContent>
          </Sheet>
        )}

        {/* Main Content */}
        <main className="flex-1 overflow-auto bg-background">
          <Outlet />
        </main>
      </div>
    </div>
  );
}