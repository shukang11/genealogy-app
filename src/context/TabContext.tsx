/**
 * Tab系统状态管理Context
 * 
 * 提供Tab标签页的状态管理，包括添加、删除、切换等操作
 */

import { createContext, useContext, useReducer, ReactNode, useEffect } from 'react';
import { Tab, TabState, TabAction, TabContextType } from '@/types/tab';
import { getGenealogyPageByPath } from '@/config/genealogy-pages';
import { LucideIcon, Users } from 'lucide-react';

// 根据路径获取icon组件的辅助函数 (预留用于localStorage恢复)
// function getIconByPath(path: string): LucideIcon {
//   const pageConfig = getGenealogyPageByPath(path);
//   return pageConfig?.icon || Users; // 使用Users作为默认图标
// }

// 初始状态
const initialState: TabState = {
  openTabs: [],
  activeTabId: null,
  maxTabs: 8,
};

// Tab reducer
function tabReducer(state: TabState, action: TabAction): TabState {
  switch (action.type) {
    case 'ADD_TAB': {
      const newTab = { ...action.payload, id: generateTabId(action.payload.path) };
      
      // 检查是否已存在相同路径的标签页
      const existingTab = state.openTabs.find(tab => tab.path === newTab.path);
      if (existingTab) {
        // 如果已存在，只切换到该标签页
        return {
          ...state,
          activeTabId: existingTab.id,
        };
      }

      // 检查是否超过最大标签页数量
      let updatedTabs = [...state.openTabs];
      if (updatedTabs.length >= state.maxTabs) {
        // 移除最旧的非默认标签页
        const removableIndex = updatedTabs.findIndex(tab => !tab.isDefault);
        if (removableIndex !== -1) {
          updatedTabs.splice(removableIndex, 1);
        }
      }

      updatedTabs.push(newTab);

      return {
        ...state,
        openTabs: updatedTabs,
        activeTabId: newTab.id,
      };
    }

    case 'REMOVE_TAB': {
      const tabToRemove = state.openTabs.find(tab => tab.id === action.payload);
      if (!tabToRemove || tabToRemove.isDefault) {
        // 不能删除默认标签页
        return state;
      }

      const updatedTabs = state.openTabs.filter(tab => tab.id !== action.payload);
      let newActiveId = state.activeTabId;

      // 如果删除的是当前激活的标签页，需要切换到其他标签页
      if (state.activeTabId === action.payload) {
        if (updatedTabs.length > 0) {
          // 优先切换到默认标签页，否则切换到最后一个标签页
          const defaultTab = updatedTabs.find(tab => tab.isDefault);
          newActiveId = defaultTab ? defaultTab.id : updatedTabs[updatedTabs.length - 1].id;
        } else {
          newActiveId = null;
        }
      }

      return {
        ...state,
        openTabs: updatedTabs,
        activeTabId: newActiveId,
      };
    }

    case 'SET_ACTIVE_TAB': {
      const tabExists = state.openTabs.some(tab => tab.id === action.payload);
      if (!tabExists) {
        return state;
      }

      return {
        ...state,
        activeTabId: action.payload,
      };
    }

    case 'CLEAR_ALL_TABS': {
      // 保留默认标签页
      const defaultTabs = state.openTabs.filter(tab => tab.isDefault);
      const newActiveId = defaultTabs.length > 0 ? defaultTabs[0].id : null;

      return {
        ...state,
        openTabs: defaultTabs,
        activeTabId: newActiveId,
      };
    }

    case 'LOAD_TABS': {
      return {
        ...state,
        ...action.payload,
      };
    }

    default:
      return state;
  }
}

// 生成Tab ID
function generateTabId(path: string): string {
  return `tab-${path.replace(/[^a-zA-Z0-9]/g, '-')}-${Date.now()}`;
}

// Context
const TabContext = createContext<TabContextType | undefined>(undefined);

// Provider组件
interface TabProviderProps {
  children: ReactNode;
}

export function TabProvider({ children }: TabProviderProps) {
  const [state, dispatch] = useReducer(tabReducer, initialState);

  // 从localStorage加载标签页状态
  useEffect(() => {
    // 暂时清理localStorage中的数据来避免icon序列化问题
    localStorage.removeItem('genealogy-tabs');
    
    /* TODO: 实现正确的icon恢复逻辑
    const savedState = localStorage.getItem('genealogy-tabs');
    if (savedState) {
      try {
        const parsedState = JSON.parse(savedState);
        // 修复从localStorage加载后icon丢失的问题
        if (parsedState.openTabs) {
          parsedState.openTabs = parsedState.openTabs.map((tab: any) => ({
            ...tab,
            // 重新从配置中获取icon组件
            icon: getIconByPath(tab.path)
          }));
        }
        dispatch({ type: 'LOAD_TABS', payload: parsedState });
      } catch (error) {
        console.error('Failed to load tabs from localStorage:', error);
      }
    }
    */
  }, []);

  // 保存标签页状态到localStorage（暂时禁用避免icon序列化问题）
  useEffect(() => {
    /* TODO: 实现正确的icon序列化逻辑
    if (state.openTabs.length > 0) {
      const stateToSave = {
        ...state,
        openTabs: state.openTabs.map(({ icon, ...tab }) => tab) // 移除icon函数
      };
      localStorage.setItem('genealogy-tabs', JSON.stringify(stateToSave));
    }
    */
  }, [state]);

  const contextValue: TabContextType = {
    state,
    
    addTab: (tab: Omit<Tab, 'id'>) => {
      dispatch({ type: 'ADD_TAB', payload: tab as Tab });
    },

    removeTab: (tabId: string) => {
      dispatch({ type: 'REMOVE_TAB', payload: tabId });
    },

    setActiveTab: (tabId: string) => {
      dispatch({ type: 'SET_ACTIVE_TAB', payload: tabId });
    },

    clearAllTabs: () => {
      dispatch({ type: 'CLEAR_ALL_TABS' });
    },

    getActiveTab: () => {
      return state.openTabs.find(tab => tab.id === state.activeTabId) || null;
    },

    hasTab: (path: string) => {
      return state.openTabs.some(tab => tab.path === path);
    },

    findTabByPath: (path: string) => {
      return state.openTabs.find(tab => tab.path === path) || null;
    },
  };

  return (
    <TabContext.Provider value={contextValue}>
      {children}
    </TabContext.Provider>
  );
}

// Hook
export function useTab(): TabContextType {
  const context = useContext(TabContext);
  if (context === undefined) {
    throw new Error('useTab must be used within a TabProvider');
  }
  return context;
}