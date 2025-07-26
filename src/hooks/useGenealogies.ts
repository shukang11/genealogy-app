/**
 * 族谱管理相关的 SWR hooks
 */

import useSWR, { mutate } from 'swr';
import { useTauriApi } from '../context/TauriContext';
import { useAppStore } from '../store';
import type { Genealogy, CreateGenealogyInput, UpdateGenealogyInput, UUID } from '../types';

// SWR Keys
export const genealogyKeys = {
  all: ['genealogies'] as const,
  lists: () => [...genealogyKeys.all, 'list'] as const,
  list: (projectId: UUID) => [...genealogyKeys.lists(), { projectId }] as const,
  details: () => [...genealogyKeys.all, 'detail'] as const,
  detail: (id: UUID) => [...genealogyKeys.details(), id] as const,
  search: (projectId: UUID, query: string) => [...genealogyKeys.all, 'search', projectId, query] as const,
};

/**
 * 获取项目下的所有族谱
 */
export function useGenealogies(projectId: UUID | null) {
  const { genealogy } = useTauriApi();
  
  return useSWR(
    projectId ? genealogyKeys.list(projectId) : null,
    () => genealogy.getByProject(projectId!),
    {
      revalidateOnMount: true,
      dedupingInterval: 30000, // 30 秒
    }
  );
}

/**
 * 根据 ID 获取族谱
 */
export function useGenealogy(id: UUID | null) {
  const { genealogy } = useTauriApi();
  
  return useSWR(
    id ? genealogyKeys.detail(id) : null,
    () => genealogy.getById(id!),
    {
      revalidateOnMount: true,
    }
  );
}

/**
 * 搜索族谱
 */
export function useSearchGenealogies(projectId: UUID | null, query: string) {
  const { genealogy } = useTauriApi();
  
  return useSWR(
    projectId && query.length > 0 ? genealogyKeys.search(projectId, query) : null,
    () => genealogy.search(projectId!, query),
    {
      dedupingInterval: 10000, // 10 秒
    }
  );
}

/**
 * 创建族谱
 */
export function useCreateGenealogy() {
  const { genealogy } = useTauriApi();
  const { setCurrentGenealogy, setLoading, setError, clearError } = useAppStore();
  
  const createGenealogy = async (projectId: UUID, input: CreateGenealogyInput) => {
    try {
      setLoading(true);
      clearError();
      
      const newGenealogy = await genealogy.create(projectId, input);
      
      // 更新族谱列表缓存
      mutate(genealogyKeys.list(projectId), (data: Genealogy[] = []) => {
        return [newGenealogy, ...data];
      }, false);
      
      // 设置为当前族谱
      setCurrentGenealogy(newGenealogy);
      setLoading(false);
      
      return newGenealogy;
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { createGenealogy };
}

/**
 * 更新族谱
 */
export function useUpdateGenealogy() {
  const { genealogy } = useTauriApi();
  const { currentGenealogy, setCurrentGenealogy, setLoading, setError, clearError } = useAppStore();
  
  const updateGenealogy = async (id: UUID, input: UpdateGenealogyInput) => {
    try {
      setLoading(true);
      clearError();
      
      const updatedGenealogy = await genealogy.update(id, input);
      
      // 更新族谱详情缓存
      mutate(genealogyKeys.detail(updatedGenealogy.id), updatedGenealogy, false);
      
      // 更新族谱列表缓存
      mutate(genealogyKeys.list(updatedGenealogy.project_id), (data: Genealogy[] = []) => {
        return data.map(g => g.id === updatedGenealogy.id ? updatedGenealogy : g);
      }, false);
      
      // 如果是当前族谱，更新当前族谱状态
      if (currentGenealogy?.id === updatedGenealogy.id) {
        setCurrentGenealogy(updatedGenealogy);
      }
      
      setLoading(false);
      return updatedGenealogy;
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { updateGenealogy };
}

/**
 * 删除族谱
 */
export function useDeleteGenealogy() {
  const { genealogy } = useTauriApi();
  const { currentGenealogy, setCurrentGenealogy, setLoading, setError, clearError } = useAppStore();
  
  const deleteGenealogy = async (id: UUID) => {
    try {
      setLoading(true);
      clearError();
      
      // 获取当前族谱数据以知道项目ID
      const currentData = await mutate(genealogyKeys.detail(id));
      const deletedGenealogy = currentData as Genealogy;
      
      await genealogy.delete(id);
      
      if (deletedGenealogy) {
        // 从族谱列表缓存中移除
        mutate(genealogyKeys.list(deletedGenealogy.project_id), (data: Genealogy[] = []) => {
          return data.filter(g => g.id !== id);
        }, false);
      }
      
      // 清除族谱详情缓存
      mutate(genealogyKeys.detail(id), undefined, false);
      
      // 如果删除的是当前族谱，清除当前族谱状态
      if (currentGenealogy?.id === id) {
        setCurrentGenealogy(null);
      }
      
      setLoading(false);
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { deleteGenealogy };
}

/**
 * 克隆族谱
 */
export function useCloneGenealogy() {
  const { genealogy } = useTauriApi();
  const { setCurrentGenealogy, setLoading, setError, clearError } = useAppStore();
  
  const cloneGenealogy = async (id: UUID, newName: string) => {
    try {
      setLoading(true);
      clearError();
      
      const clonedGenealogy = await genealogy.clone(id, newName);
      
      // 更新族谱列表缓存
      mutate(genealogyKeys.list(clonedGenealogy.project_id), (data: Genealogy[] = []) => {
        return [clonedGenealogy, ...data];
      }, false);
      
      // 设置为当前族谱
      setCurrentGenealogy(clonedGenealogy);
      setLoading(false);
      
      return clonedGenealogy;
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { cloneGenealogy };
}

/**
 * 更新族谱最后打开时间
 */
export function useUpdateGenealogyLastOpened() {
  const { genealogy } = useTauriApi();
  
  const updateLastOpened = async (id: UUID) => {
    try {
      await genealogy.updateLastOpened(id);
      
      // 刷新族谱数据
      mutate(genealogyKeys.detail(id));
      
      // 获取族谱信息以刷新对应项目的列表
      const genealogyData = await mutate(genealogyKeys.detail(id));
      if (genealogyData) {
        mutate(genealogyKeys.list((genealogyData as Genealogy).project_id));
      }
    } catch (error) {
      // 静默执行，不显示错误
      console.warn('Failed to update genealogy last opened time:', error);
    }
  };
  
  return { updateLastOpened };
}