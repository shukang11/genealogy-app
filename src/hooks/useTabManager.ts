/**
 * Tab管理工具Hook
 * 
 * 提供便捷的Tab操作方法，结合路由导航功能
 */

import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useTab } from '@/context/TabContext';
import { buildGenealogyPagePath, getGenealogyPageByPath, defaultGenealogyPage } from '@/config/genealogy-pages';
import { Tab } from '@/types/tab';

export function useTabManager() {
  const navigate = useNavigate();
  const location = useLocation();
  const { projectId, genealogyId } = useParams();
  const { addTab, setActiveTab, findTabByPath, state } = useTab();

  /**
   * 打开族谱功能页面
   */
  const openGenealogyPage = (pagePath: string) => {
    if (!projectId || !genealogyId) {
      console.error('Project ID or Genealogy ID is missing');
      return;
    }

    // 查找页面配置
    const pageConfig = getGenealogyPageByPath(pagePath);
    if (!pageConfig) {
      console.error(`Unknown genealogy page: ${pagePath}`);
      return;
    }

    // 生成完整路径
    const fullPath = buildGenealogyPagePath(projectId, genealogyId, pagePath);

    // 检查是否已存在Tab
    const existingTab = findTabByPath(pageConfig.path);
    if (existingTab) {
      // 如果已存在，直接切换并导航
      setActiveTab(existingTab.id);
      navigate(fullPath);
      return;
    }

    // 创建新Tab
    const newTab: Omit<Tab, 'id'> = {
      name: pageConfig.name,
      path: pageConfig.path,
      icon: pageConfig.icon,
      closable: true,
      isDefault: pageConfig.id === defaultGenealogyPage.id,
    };

    // 添加Tab并导航
    addTab(newTab);
    navigate(fullPath);
  };

  /**
   * 打开默认页面（人员管理）
   */
  const openDefaultPage = () => {
    openGenealogyPage(defaultGenealogyPage.path);
  };

  /**
   * 根据当前路径同步Tab状态
   */
  const syncTabWithCurrentPath = () => {
    // 暂时简化逻辑，避免复杂的路径解析
    try {
      if (!projectId || !genealogyId) return;
      
      const pathSegments = location.pathname.split('/');
      const lastSegment = pathSegments[pathSegments.length - 1];
      
      // 只处理简单的页面路径
      const pageConfig = getGenealogyPageByPath(lastSegment);
      if (pageConfig) {
        const existingTab = findTabByPath(pageConfig.path);
        if (!existingTab) {
          const newTab: Omit<Tab, 'id'> = {
            name: pageConfig.name,
            path: pageConfig.path,
            icon: pageConfig.icon,
            closable: true,
            isDefault: pageConfig.id === defaultGenealogyPage.id,
          };
          addTab(newTab);
        } else {
          setActiveTab(existingTab.id);
        }
      }
    } catch (error) {
      console.error('Error in syncTabWithCurrentPath:', error);
    }
  };

  /**
   * 获取当前激活的页面配置
   */
  const getCurrentPageConfig = () => {
    const activeTab = state.openTabs.find(tab => tab.id === state.activeTabId);
    if (activeTab) {
      return getGenealogyPageByPath(activeTab.path);
    }
    return null;
  };

  return {
    openGenealogyPage,
    openDefaultPage,
    syncTabWithCurrentPath,
    getCurrentPageConfig,
  };
}