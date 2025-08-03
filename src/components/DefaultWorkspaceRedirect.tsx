/**
 * 默认工作区重定向组件
 * 
 * 在应用初始化完成后，自动重定向到默认工作区的默认族谱
 */

import { Navigate } from 'react-router-dom';
import { useCurrentProject, useCurrentGenealogy } from '@/store';

export function DefaultWorkspaceRedirect() {
  const currentProject = useCurrentProject();
  const currentGenealogy = useCurrentGenealogy();

  // 如果有当前项目和族谱，重定向到族谱页面
  if (currentProject && currentGenealogy) {
    return (
      <Navigate 
        to={`/project/${currentProject.id}/genealogy/${currentGenealogy.id}/persons`} 
        replace 
      />
    );
  }

  // 如果只有项目没有族谱，重定向到项目概览
  if (currentProject && !currentGenealogy) {
    return (
      <Navigate 
        to={`/project/${currentProject.id}`} 
        replace 
      />
    );
  }

  // 如果都没有，重定向到项目管理页面
  return (
    <Navigate 
      to="/projects" 
      replace 
    />
  );
}