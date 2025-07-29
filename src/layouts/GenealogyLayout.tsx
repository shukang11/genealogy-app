/**
 * 族谱级布局组件
 * 
 * 用于族谱内页面的布局
 */

import { Outlet } from 'react-router-dom';

export function GenealogyLayout() {
  return (
    <div className="container mx-auto px-4 py-6">
      <Outlet />
    </div>
  );
}