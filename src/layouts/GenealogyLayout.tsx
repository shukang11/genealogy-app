/**
 * 族谱级布局组件
 * 
 * 集成Tab系统，简化布局结构
 */

import { Outlet } from 'react-router-dom';

export function GenealogyLayout() {
  return (
    <div className="flex flex-col h-full">
      {/* 暂时移除Tab系统，先确保基础布局工作 */}
      <div className="bg-border p-4">
        <h2 className="text-lg font-semibold">族谱管理</h2>
      </div>

      {/* 主内容区域 */}
      <div className="flex-1 overflow-auto bg-muted/5 p-4">
        <Outlet />
      </div>
    </div>
  );
}