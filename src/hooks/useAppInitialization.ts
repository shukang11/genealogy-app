/**
 * 应用初始化Hook
 * 
 * 负责应用启动时的初始化逻辑：
 * 1. 确保存在默认工作区
 * 2. 确保默认工作区有默认族谱
 * 3. 设置当前工作区和族谱
 */

import { useEffect, useState } from 'react';
import { useAppStore } from '@/store';
import { useTauriApi } from '@/context/TauriContext';
import type { Project, Genealogy } from '@/types';

// 默认工作区配置
const DEFAULT_WORKSPACE = {
  name: '我的家族工作区',
  description: '默认的家族工作区，用于管理您的族谱信息',
};

// 默认族谱配置
const DEFAULT_GENEALOGY = {
  name: '主族谱',
  description: '家族主要的族谱记录，记录家族成员的基本信息和关系',
  is_main: true,
};

export function useAppInitialization() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  
  const { project, genealogy } = useTauriApi();
  const { 
    currentProject, 
    currentGenealogy,
    setCurrentProject, 
    setCurrentGenealogy,
    setLoading,
    setError,
    clearError
  } = useAppStore();

  const initializeApp = async () => {
    try {
      setLoading(true);
      clearError();

      // 第一步：确保存在默认工作区
      let workspaceToUse: Project;
      
      // 检查是否有保存的当前工作区
      const savedProjectId = localStorage.getItem('currentProjectId');
      if (savedProjectId && !currentProject) {
        try {
          const savedProject = await project.getById(savedProjectId);
          if (savedProject) {
            workspaceToUse = savedProject;
            setCurrentProject(savedProject);
          } else {
            localStorage.removeItem('currentProjectId');
            throw new Error('Saved project not found');
          }
        } catch (error) {
          console.warn('Failed to load saved project:', error);
          localStorage.removeItem('currentProjectId');
        }
      }

      // 如果没有当前工作区，查找或创建默认工作区
      if (!workspaceToUse! && !currentProject) {
        const allProjects = await project.getAll();
        
        if (allProjects.length === 0) {
          // 没有任何工作区，创建默认工作区
          console.log('No projects found, creating default workspace...');
          workspaceToUse = await project.create(DEFAULT_WORKSPACE);
          setCurrentProject(workspaceToUse);
          localStorage.setItem('currentProjectId', workspaceToUse.id);
        } else {
          // 有工作区，使用第一个
          workspaceToUse = allProjects[0];
          setCurrentProject(workspaceToUse);
          localStorage.setItem('currentProjectId', workspaceToUse.id);
        }
      } else if (currentProject) {
        workspaceToUse = currentProject;
      }

      // 第二步：确保工作区有默认族谱
      if (workspaceToUse!) {
        let genealogyToUse: Genealogy;

        // 检查是否有保存的当前族谱
        const savedGenealogyId = localStorage.getItem(`currentGenealogy_${workspaceToUse.id}`);
        if (savedGenealogyId && !currentGenealogy) {
          try {
            const genealogies = await project.getGenealogies(workspaceToUse.id);
            const savedGenealogy = genealogies.find(g => g.id === savedGenealogyId);
            if (savedGenealogy) {
              genealogyToUse = savedGenealogy;
              setCurrentGenealogy(savedGenealogy);
            } else {
              localStorage.removeItem(`currentGenealogy_${workspaceToUse.id}`);
              throw new Error('Saved genealogy not found');
            }
          } catch (error) {
            console.warn('Failed to load saved genealogy:', error);
            localStorage.removeItem(`currentGenealogy_${workspaceToUse.id}`);
          }
        }

        // 如果没有当前族谱，查找或创建默认族谱
        if (!genealogyToUse! && !currentGenealogy) {
          const genealogies = await project.getGenealogies(workspaceToUse.id);
          
          if (genealogies.length === 0) {
            // 没有族谱，创建默认族谱
            console.log('No genealogies found, creating default genealogy...');
            genealogyToUse = await genealogy.create(workspaceToUse.id, DEFAULT_GENEALOGY);
            setCurrentGenealogy(genealogyToUse);
            localStorage.setItem(`currentGenealogy_${workspaceToUse.id}`, genealogyToUse.id);
          } else {
            // 有族谱，使用第一个（优先选择主族谱）
            const mainGenealogy = genealogies.find(g => g.is_main);
            genealogyToUse = mainGenealogy || genealogies[0];
            setCurrentGenealogy(genealogyToUse);
            localStorage.setItem(`currentGenealogy_${workspaceToUse.id}`, genealogyToUse.id);
          }
        }
      }

      setIsInitialized(true);
      console.log('App initialization completed successfully');
      
    } catch (error) {
      console.error('Failed to initialize app:', error);
      setInitError(error instanceof Error ? error.message : 'Unknown error');
      setError('应用初始化失败，请刷新页面重试');
      
      // 即使初始化失败，也设置最基本的状态以防止应用崩溃
      if (!currentProject) {
        const tempProject: Project = {
          id: 'temp-default',
          name: DEFAULT_WORKSPACE.name,
          description: DEFAULT_WORKSPACE.description,
          genealogy_count: 1,
          total_person_count: 0,
          total_family_count: 0,
          total_event_count: 0,
          total_media_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_opened_at: new Date().toISOString(),
        };
        setCurrentProject(tempProject);
      }
      
      if (!currentGenealogy) {
        const tempGenealogy: Genealogy = {
          id: 'temp-default',
          project_id: currentProject?.id || 'temp-default',
          name: DEFAULT_GENEALOGY.name,
          description: DEFAULT_GENEALOGY.description,
          is_main: true,
          total_persons: 0,
          total_families: 0,
          total_events: 0,
          total_media: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setCurrentGenealogy(tempGenealogy);
      }
      
      setIsInitialized(true);
    } finally {
      setLoading(false);
    }
  };

  // 只在应用启动时初始化一次
  useEffect(() => {
    if (!isInitialized) {
      initializeApp();
    }
  }, []);

  return {
    isInitialized,
    initError,
    reinitialize: () => {
      setIsInitialized(false);
      setInitError(null);
    }
  };
}