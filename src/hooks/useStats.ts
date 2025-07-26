/**
 * 统计功能相关的 SWR hooks
 */

import useSWR from 'swr';
import { useTauriApi } from '../context/TauriContext';
import type { UUID } from '../types';

// SWR Keys
export const statsKeys = {
  all: ['stats'] as const,
  overview: (genealogyId: UUID) => [...statsKeys.all, 'overview', genealogyId] as const,
  family: (genealogyId: UUID, familyId: UUID) => [...statsKeys.all, 'family', genealogyId, familyId] as const,
  media: (genealogyId: UUID) => [...statsKeys.all, 'media', genealogyId] as const,
  eventTypes: (genealogyId: UUID) => [...statsKeys.all, 'eventTypes', genealogyId] as const,
  birthTrends: (genealogyId: UUID) => [...statsKeys.all, 'birthTrends', genealogyId] as const,
  ageDistribution: (genealogyId: UUID) => [...statsKeys.all, 'ageDistribution', genealogyId] as const,
  locationStats: (genealogyId: UUID) => [...statsKeys.all, 'locationStats', genealogyId] as const,
  growthTrends: (genealogyId: UUID) => [...statsKeys.all, 'growthTrends', genealogyId] as const,
};

/**
 * 获取概览统计信息
 */
export function useOverviewStats(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.overview(genealogyId) : null,
    () => stats.getOverview(genealogyId!),
    {
      revalidateOnMount: true,
      dedupingInterval: 60000, // 1 分钟
    }
  );
}

/**
 * 获取家庭统计信息
 */
export function useFamilyStats(genealogyId: UUID | null, familyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId && familyId ? statsKeys.family(genealogyId, familyId) : null,
    () => stats.getFamily(genealogyId!, familyId!),
    {
      dedupingInterval: 60000,
    }
  );
}

/**
 * 获取媒体统计信息
 */
export function useMediaStats(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.media(genealogyId) : null,
    () => stats.getMedia(genealogyId!),
    {
      dedupingInterval: 60000,
    }
  );
}

/**
 * 获取事件类型统计
 */
export function useEventTypeStats(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.eventTypes(genealogyId) : null,
    () => stats.getEventTypes(genealogyId!),
    {
      dedupingInterval: 60000,
    }
  );
}

/**
 * 获取出生趋势数据
 */
export function useBirthTrends(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.birthTrends(genealogyId) : null,
    () => stats.getBirthTrends(genealogyId!),
    {
      dedupingInterval: 300000, // 5 分钟
    }
  );
}

/**
 * 获取年龄分布数据
 */
export function useAgeDistribution(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.ageDistribution(genealogyId) : null,
    () => stats.getAgeDistribution(genealogyId!),
    {
      dedupingInterval: 300000, // 5 分钟
    }
  );
}

/**
 * 获取地理位置统计
 */
export function useLocationStats(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.locationStats(genealogyId) : null,
    () => stats.getLocationStats(genealogyId!),
    {
      dedupingInterval: 300000, // 5 分钟
    }
  );
}

/**
 * 获取增长趋势数据
 */
export function useGrowthTrends(genealogyId: UUID | null) {
  const { stats } = useTauriApi();
  
  return useSWR(
    genealogyId ? statsKeys.growthTrends(genealogyId) : null,
    () => stats.getGrowthTrends(genealogyId!),
    {
      dedupingInterval: 300000, // 5 分钟
    }
  );
}