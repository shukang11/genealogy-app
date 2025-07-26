/**
 * 搜索功能相关的 SWR hooks
 */

import useSWR from 'swr';
import { useTauriApi } from '../context/TauriContext';
import { useFilterStore } from '../store';
import type { UUID } from '../types';

// SWR Keys
export const searchKeys = {
  all: ['search'] as const,
  global: (genealogyId: UUID, query: string, type?: string) => 
    [...searchKeys.all, 'global', genealogyId, query, type] as const,
  persons: (genealogyId: UUID, query: string) => 
    [...searchKeys.all, 'persons', genealogyId, query] as const,
  families: (genealogyId: UUID, query: string) => 
    [...searchKeys.all, 'families', genealogyId, query] as const,
  events: (genealogyId: UUID, query: string) => 
    [...searchKeys.all, 'events', genealogyId, query] as const,
  suggestions: (genealogyId: UUID, query: string) => 
    [...searchKeys.all, 'suggestions', genealogyId, query] as const,
  byLocation: (genealogyId: UUID, location: string) => 
    [...searchKeys.all, 'location', genealogyId, location] as const,
  byDateRange: (genealogyId: UUID, startDate: string, endDate: string) => 
    [...searchKeys.all, 'dateRange', genealogyId, startDate, endDate] as const,
  advanced: (genealogyId: UUID, params: Record<string, any>) => 
    [...searchKeys.all, 'advanced', genealogyId, params] as const,
};

/**
 * 全局搜索
 */
export function useGlobalSearch(genealogyId: UUID | null, query: string, searchType?: string) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && query.length > 0 ? searchKeys.global(genealogyId, query, searchType) : null,
    () => search.global(genealogyId!, query, searchType),
    {
      dedupingInterval: 30000, // 30 秒
      revalidateOnFocus: false,
    }
  );
}

/**
 * 搜索人员
 */
export function useSearchPersons(genealogyId: UUID | null, query: string, limit?: number) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && query.length > 0 ? searchKeys.persons(genealogyId, query) : null,
    () => search.persons(genealogyId!, query, limit),
    {
      dedupingInterval: 30000,
      revalidateOnFocus: false,
    }
  );
}

/**
 * 搜索家庭
 */
export function useSearchFamilies(genealogyId: UUID | null, query: string, limit?: number) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && query.length > 0 ? searchKeys.families(genealogyId, query) : null,
    () => search.families(genealogyId!, query, limit),
    {
      dedupingInterval: 30000,
      revalidateOnFocus: false,
    }
  );
}

/**
 * 搜索事件
 */
export function useSearchEvents(genealogyId: UUID | null, query: string, limit?: number) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && query.length > 0 ? searchKeys.events(genealogyId, query) : null,
    () => search.events(genealogyId!, query, limit),
    {
      dedupingInterval: 30000,
      revalidateOnFocus: false,
    }
  );
}

/**
 * 获取搜索建议
 */
export function useSearchSuggestions(genealogyId: UUID | null, query: string, limit?: number) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && query.length > 0 ? searchKeys.suggestions(genealogyId, query) : null,
    () => search.suggestions(genealogyId!, query, limit),
    {
      dedupingInterval: 10000, // 10 秒
      revalidateOnFocus: false,
    }
  );
}

/**
 * 按地理位置搜索
 */
export function useSearchByLocation(genealogyId: UUID | null, location: string) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && location.length > 0 ? searchKeys.byLocation(genealogyId, location) : null,
    () => search.byLocation(genealogyId!, location),
    {
      dedupingInterval: 60000, // 1 分钟
      revalidateOnFocus: false,
    }
  );
}

/**
 * 按日期范围搜索
 */
export function useSearchByDateRange(
  genealogyId: UUID | null, 
  startDate: string, 
  endDate: string
) {
  const { search } = useTauriApi();
  
  return useSWR(
    genealogyId && startDate && endDate ? searchKeys.byDateRange(genealogyId, startDate, endDate) : null,
    () => search.byDateRange(genealogyId!, startDate, endDate),
    {
      dedupingInterval: 60000, // 1 分钟
      revalidateOnFocus: false,
    }
  );
}

/**
 * 高级人员搜索
 */
export function useAdvancedPersonSearch(genealogyId: UUID | null, params: {
  firstName?: string;
  lastName?: string;
  birthYear?: number;
  deathYear?: number;
  location?: string;
  isLiving?: boolean;
}) {
  const { search } = useTauriApi();
  
  // 检查是否有任何搜索参数
  const hasParams = Object.values(params).some(value => 
    value !== undefined && value !== null && value !== ''
  );
  
  return useSWR(
    genealogyId && hasParams ? searchKeys.advanced(genealogyId, params) : null,
    () => search.advancedPersonSearch(
      genealogyId!,
      params.firstName,
      params.lastName,
      params.birthYear,
      params.deathYear,
      params.location,
      params.isLiving
    ),
    {
      dedupingInterval: 60000, // 1 分钟
      revalidateOnFocus: false,
    }
  );
}

/**
 * 使用当前过滤器的搜索 hook
 */
export function useFilteredSearch(genealogyId: UUID | null) {
  const { searchQuery, searchType } = useFilterStore();
  
  return useGlobalSearch(
    genealogyId,
    searchQuery,
    searchType === 'all' ? undefined : searchType
  );
}