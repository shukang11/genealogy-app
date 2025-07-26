/**
 * 项目管理相关的 SWR hooks
 */

import useSWR, { mutate } from 'swr';
import useSWRMutation from 'swr/mutation';
import { useTauriApi } from '../context/TauriContext';
import { useAppStore } from '../store';
import type { Project, CreateProjectInput, UpdateProjectInput, UUID } from '../types';

// SWR Keys
export const projectKeys = {
  all: 'projects',
  detail: (id: UUID) => `projects/${id}`,
  search: (query: string) => `projects/search?q=${query}`,
};

/**
 * 获取所有项目
 */
export function useProjects() {
  const { project } = useTauriApi();
  
  return useSWR(projectKeys.all, () => project.getAll(), {
    revalidateOnMount: true,
    dedupingInterval: 30000, // 30 秒去重
  });
}

/**
 * 根据 ID 获取项目
 */
export function useProject(id: UUID | null) {
  const { project } = useTauriApi();
  
  return useSWR(
    id ? projectKeys.detail(id) : null,
    () => project.getById(id!),
    {
      dedupingInterval: 60000, // 60 秒去重，单个项目数据变化更少
    }
  );
}

/**
 * 搜索项目
 */
export function useSearchProjects(query: string) {
  const { project } = useTauriApi();
  
  return useSWR(
    query.length > 0 ? projectKeys.search(query) : null,
    () => project.search(query),
    {
      dedupingInterval: 10000, // 10 秒去重
    }
  );
}

/**
 * 创建项目的 mutation hook
 */
export function useCreateProject() {
  const { project } = useTauriApi();
  const { setCurrentProject, setLoading, setError, clearError } = useAppStore();
  
  return useSWRMutation(
    projectKeys.all,
    async (_key, { arg }: { arg: CreateProjectInput }) => {
      setLoading(true);
      clearError();
      
      try {
        const newProject = await project.create(arg);
        
        // 乐观更新缓存
        mutate(
          projectKeys.all,
          (projects: Project[] = []) => [newProject, ...projects],
          false
        );
        
        // 设置为当前项目
        setCurrentProject(newProject);
        setLoading(false);
        
        // 重新验证数据
        mutate(projectKeys.all);
        
        return newProject;
      } catch (error) {
        setError((error as Error).message);
        setLoading(false);
        throw error;
      }
    }
  );
}

/**
 * 更新项目的 mutation hook
 */
export function useUpdateProject() {
  const { project } = useTauriApi();
  const { currentProject, setCurrentProject, setLoading, setError, clearError } = useAppStore();
  
  return useSWRMutation(
    projectKeys.all,
    async (_key, { arg }: { arg: { id: UUID; input: UpdateProjectInput } }) => {
      setLoading(true);
      clearError();
      
      try {
        const updatedProject = await project.update(arg.id, arg.input);
        
        // 乐观更新缓存
        mutate(
          projectKeys.all,
          (projects: Project[] = []) =>
            projects.map(p => p.id === arg.id ? updatedProject : p),
          false
        );
        
        // 更新单个项目缓存
        mutate(projectKeys.detail(arg.id), updatedProject, false);
        
        // 如果是当前项目，更新当前项目状态
        if (currentProject?.id === arg.id) {
          setCurrentProject(updatedProject);
        }
        
        setLoading(false);
        
        // 重新验证数据
        mutate(projectKeys.all);
        mutate(projectKeys.detail(arg.id));
        
        return updatedProject;
      } catch (error) {
        setError((error as Error).message);
        setLoading(false);
        throw error;
      }
    }
  );
}

/**
 * 删除项目的 mutation hook
 */
export function useDeleteProject() {
  const { project } = useTauriApi();
  const { currentProject, setCurrentProject, setLoading, setError, clearError } = useAppStore();
  
  return useSWRMutation(
    projectKeys.all,
    async (_key, { arg }: { arg: UUID }) => {
      setLoading(true);
      clearError();
      
      try {
        await project.delete(arg);
        
        // 乐观更新缓存
        mutate(
          projectKeys.all,
          (projects: Project[] = []) => projects.filter(p => p.id !== arg),
          false
        );
        
        // 移除单个项目缓存
        mutate(projectKeys.detail(arg), undefined, false);
        
        // 如果删除的是当前项目，清除当前项目状态
        if (currentProject?.id === arg) {
          setCurrentProject(null);
        }
        
        setLoading(false);
        
        // 重新验证数据
        mutate(projectKeys.all);
        
        return true;
      } catch (error) {
        setError((error as Error).message);
        setLoading(false);
        throw error;
      }
    }
  );
}

/**
 * 更新项目最后打开时间
 */
export function useUpdateProjectLastOpened() {
  const { project } = useTauriApi();
  
  return useSWRMutation(
    'project-last-opened',
    async (_key, { arg }: { arg: UUID }) => {
      await project.updateLastOpened(arg);
      
      // 静默更新缓存
      mutate(projectKeys.detail(arg));
      mutate(projectKeys.all);
      
      return true;
    },
    {
      onError: () => {
        // 静默失败，不显示错误
      },
    }
  );
}