/**
 * 族谱级布局组件
 * 
 * 用于族谱内的具体功能页面
 * 包含族谱导航和功能切换
 */

import { Outlet } from 'react-router-dom';
import { GenealogyHeader } from './GenealogyHeader';

export function GenealogyLayout() {
  return (
    <div className="min-h-screen bg-gray-50">
      <GenealogyHeader />
      
      <main className="pt-20">
        <div className="container mx-auto px-4 py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}