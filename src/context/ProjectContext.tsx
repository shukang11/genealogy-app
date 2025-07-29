/**
 * 项目上下文管理
 * 
 * 提供全局的项目状态管理，包括当前选中的项目信息
 */

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export interface Project {
  id: string;
  name: string;
  description?: string;
  database_path: string;
  thumbnail?: string;
  last_opened_at?: string;
  created_at: string;
  updated_at: string;
  total_genealogies: number;
  total_persons: number;
  total_families: number;
  total_events: number;
  total_media: number;
  genealogy_count?: number; // 兼容字段
}

interface ProjectContextType {
  currentProject: Project | null;
  setCurrentProject: (project: Project | null) => void;
  selectProject: (project: Project) => void;
  clearProject: () => void;
  isProjectSelected: boolean;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

interface ProjectProviderProps {
  children: ReactNode;
}

export function ProjectProvider({ children }: ProjectProviderProps) {
  const [currentProject, setCurrentProject] = useState<Project | null>(null);

  // 从 localStorage 恢复项目状态
  useEffect(() => {
    const savedProject = localStorage.getItem('currentProject');
    if (savedProject) {
      try {
        setCurrentProject(JSON.parse(savedProject));
      } catch (error) {
        console.error('Failed to restore project from localStorage:', error);
        localStorage.removeItem('currentProject');
      }
    }
  }, []);

  // 保存项目状态到 localStorage
  useEffect(() => {
    if (currentProject) {
      localStorage.setItem('currentProject', JSON.stringify(currentProject));
    } else {
      localStorage.removeItem('currentProject');
    }
  }, [currentProject]);

  const selectProject = (project: Project) => {
    setCurrentProject(project);
    console.log('Selected project:', project.name);
  };

  const clearProject = () => {
    setCurrentProject(null);
    console.log('Cleared current project');
  };

  const isProjectSelected = currentProject !== null;

  const value: ProjectContextType = {
    currentProject,
    setCurrentProject,
    selectProject,
    clearProject,
    isProjectSelected,
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}