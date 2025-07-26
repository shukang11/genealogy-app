/**
 * 应用级布局组件
 * 
 * 用于包裹整个应用，处理全局状态和导航
 * 主要用于项目管理、设置等顶级页面
 */

import { Outlet } from 'react-router-dom';
import { AppHeader } from './AppHeader';

export function AppLayout() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      <AppHeader />
      <main className="pt-16">
        <Outlet />
      </main>
    </div>
  );
}