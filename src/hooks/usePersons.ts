/**
 * 人员管理相关的 SWR hooks
 */

import useSWR, { mutate } from 'swr';
import { useTauriApi } from '../context/TauriContext';
import { useAppStore } from '../store';
import type { Person, CreatePersonInput, UpdatePersonInput, UUID } from '../types';

// SWR Keys
export const personKeys = {
  all: ['persons'] as const,
  lists: () => [...personKeys.all, 'list'] as const,
  list: (genealogyId: UUID) => [...personKeys.lists(), { genealogyId }] as const,
  details: () => [...personKeys.all, 'detail'] as const,
  detail: (genealogyId: UUID, id: UUID) => [...personKeys.details(), genealogyId, id] as const,
  relationships: (genealogyId: UUID, personId: UUID) => 
    [...personKeys.all, 'relationships', genealogyId, personId] as const,
};

/**
 * 获取族谱下的所有人员
 */
export function usePersons(genealogyId: UUID | null) {
  const { person } = useTauriApi();
  
  return useSWR(
    genealogyId ? personKeys.list(genealogyId) : null,
    () => person.getByGenealogy(genealogyId!),
    {
      revalidateOnMount: true,
      dedupingInterval: 30000, // 30 秒
    }
  );
}

/**
 * 根据 ID 获取人员
 */
export function usePerson(genealogyId: UUID | null, personId: UUID | null) {
  const { person } = useTauriApi();
  
  return useSWR(
    genealogyId && personId ? personKeys.detail(genealogyId, personId) : null,
    () => person.getById(genealogyId!, personId!),
    {
      revalidateOnMount: true,
    }
  );
}

/**
 * 获取人员的关系
 */
export function usePersonRelationships(genealogyId: UUID | null, personId: UUID | null) {
  const { person } = useTauriApi();
  
  return useSWR(
    genealogyId && personId ? personKeys.relationships(genealogyId, personId) : null,
    () => person.getRelationships(genealogyId!, personId!),
    {
      revalidateOnMount: true,
      dedupingInterval: 60000, // 60 秒
    }
  );
}

/**
 * 创建人员
 */
export function useCreatePerson() {
  const { person } = useTauriApi();
  const { setLoading, setError, clearError } = useAppStore();
  
  const createPerson = async (genealogyId: UUID, input: CreatePersonInput) => {
    try {
      setLoading(true);
      clearError();
      
      const newPerson = await person.create(genealogyId, input);
      
      // 更新人员列表缓存
      mutate(personKeys.list(genealogyId), (data: Person[] = []) => {
        return [newPerson, ...data];
      }, false);
      
      setLoading(false);
      return newPerson;
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { createPerson };
}

/**
 * 更新人员
 */
export function useUpdatePerson() {
  const { person } = useTauriApi();
  const { setLoading, setError, clearError } = useAppStore();
  
  const updatePerson = async (genealogyId: UUID, id: UUID, input: UpdatePersonInput) => {
    try {
      setLoading(true);
      clearError();
      
      const updatedPerson = await person.update(genealogyId, id, input);
      
      // 更新人员详情缓存
      mutate(personKeys.detail(genealogyId, updatedPerson.id), updatedPerson, false);
      
      // 更新人员列表缓存
      mutate(personKeys.list(genealogyId), (data: Person[] = []) => {
        return data.map(p => p.id === updatedPerson.id ? updatedPerson : p);
      }, false);
      
      setLoading(false);
      return updatedPerson;
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { updatePerson };
}

/**
 * 删除人员
 */
export function useDeletePerson() {
  const { person } = useTauriApi();
  const { setLoading, setError, clearError } = useAppStore();
  
  const deletePerson = async (genealogyId: UUID, id: UUID) => {
    try {
      setLoading(true);
      clearError();
      
      await person.delete(genealogyId, id);
      
      // 从人员列表缓存中移除
      mutate(personKeys.list(genealogyId), (data: Person[] = []) => {
        return data.filter(p => p.id !== id);
      }, false);
      
      // 清除人员详情缓存
      mutate(personKeys.detail(genealogyId, id), undefined, false);
      
      // 清除人员关系缓存
      mutate(personKeys.relationships(genealogyId, id), undefined, false);
      
      setLoading(false);
    } catch (error) {
      setError((error as Error).message);
      setLoading(false);
      throw error;
    }
  };
  
  return { deletePerson };
}