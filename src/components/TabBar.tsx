/**
 * Tab标签栏组件
 * 
 * 显示已打开的标签页，支持切换和关闭操作
 */

import { useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useTab } from '@/context/TabContext';
import { buildGenealogyPagePath } from '@/config/genealogy-pages';

interface TabBarProps {
  className?: string;
}

export function TabBar({ className }: TabBarProps) {
  const navigate = useNavigate();
  const { projectId, genealogyId } = useParams();
  const { state, setActiveTab, removeTab } = useTab();

  // 处理标签页点击
  const handleTabClick = (tabId: string) => {
    const tab = state.openTabs.find(t => t.id === tabId);
    if (tab && projectId && genealogyId) {
      setActiveTab(tabId);
      const fullPath = buildGenealogyPagePath(projectId, genealogyId, tab.path);
      navigate(fullPath);
    }
  };

  // 处理标签页关闭
  const handleTabClose = (event: React.MouseEvent, tabId: string) => {
    event.stopPropagation();
    
    // 检查是否有导航需要处理
    const remainingTabs = state.openTabs.filter(t => t.id !== tabId);
    
    // 如果关闭的是当前活跃Tab且还有其他Tab，切换到第一个Tab
    if (tabId === state.activeTabId && remainingTabs.length > 0 && projectId && genealogyId) {
      const nextTab = remainingTabs[0];
      const fullPath = buildGenealogyPagePath(projectId, genealogyId, nextTab.path);
      navigate(fullPath);
    }
    
    removeTab(tabId);
  };

  // 如果没有打开的标签页，不显示TabBar
  if (state.openTabs.length === 0) {
    return null;
  }

  return (
    <div className={cn('border-b bg-background', className)}>
      <div className="container mx-auto px-4">
        <ScrollArea className="w-full">
          <div className="flex items-center space-x-1 py-2">
            {state.openTabs.map((tab) => {
              const isActive = tab.id === state.activeTabId;
              const IconComponent = tab.icon;

              return (
                <div
                  key={tab.id}
                  className={cn(
                    'group flex items-center space-x-2 px-3 py-2 rounded-md cursor-pointer select-none transition-all duration-200',
                    'border border-transparent hover:border-border hover:bg-muted/50',
                    isActive && 'bg-primary/5 border-primary/20 text-primary'
                  )}
                  onClick={() => handleTabClick(tab.id)}
                >
                  {IconComponent && <IconComponent className="h-4 w-4 flex-shrink-0" />}
                  <span className="text-sm font-medium truncate min-w-0 max-w-32">
                    {tab.name}
                  </span>
                  
                  {/* 关闭按钮 */}
                  {tab.closable !== false && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(
                        'h-5 w-5 p-0 opacity-0 group-hover:opacity-100 hover:bg-destructive hover:text-destructive-foreground transition-all duration-200',
                        isActive && 'opacity-70'
                      )}
                      onClick={(e) => handleTabClose(e, tab.id)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              );
            })}

            {/* 分隔线 */}
            {state.openTabs.length > 0 && (
              <div className="h-6 w-px bg-border mx-2" />
            )}

            {/* 显示标签页数量提示 */}
            <div className="text-xs text-muted-foreground px-2 py-1">
              {state.openTabs.length}/{state.maxTabs}
            </div>
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
    </div>
  );
}