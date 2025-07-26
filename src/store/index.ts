/**
 * 应用全局状态管理
 * 
 * 使用 Zustand 管理应用级别的状态，包括当前项目、族谱、用户设置等
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Project, Genealogy } from '../types';

// 应用状态接口
interface AppState {
  // 当前项目和族谱
  currentProject: Project | null;
  currentGenealogy: Genealogy | null;
  
  // 最近使用的项目和族谱
  recentProjects: Project[];
  recentGenealogies: Genealogy[];
  
  // UI 状态
  isLoading: boolean;
  isSidebarOpen: boolean;
  theme: 'light' | 'dark' | 'system';
  
  // 错误状态
  error: string | null;
  
  // Actions
  setCurrentProject: (project: Project | null) => void;
  setCurrentGenealogy: (genealogy: Genealogy | null) => void;
  addRecentProject: (project: Project) => void;
  addRecentGenealogy: (genealogy: Genealogy) => void;
  setLoading: (loading: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  
  // 重置状态
  reset: () => void;
}

// 创建应用状态 store
export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // 初始状态
      currentProject: null,
      currentGenealogy: null,
      recentProjects: [],
      recentGenealogies: [],
      isLoading: false,
      isSidebarOpen: true,
      theme: 'system',
      error: null,

      // Actions
      setCurrentProject: (project) => {
        set({ currentProject: project });
        if (project) {
          get().addRecentProject(project);
        }
      },

      setCurrentGenealogy: (genealogy) => {
        set({ currentGenealogy: genealogy });
        if (genealogy) {
          get().addRecentGenealogy(genealogy);
        }
      },

      addRecentProject: (project) => {
        const { recentProjects } = get();
        const filtered = recentProjects.filter(p => p.id !== project.id);
        const newRecent = [project, ...filtered].slice(0, 10); // 保留最近 10 个
        set({ recentProjects: newRecent });
      },

      addRecentGenealogy: (genealogy) => {
        const { recentGenealogies } = get();
        const filtered = recentGenealogies.filter(g => g.id !== genealogy.id);
        const newRecent = [genealogy, ...filtered].slice(0, 10); // 保留最近 10 个
        set({ recentGenealogies: newRecent });
      },

      setLoading: (loading) => set({ isLoading: loading }),
      
      setSidebarOpen: (open) => set({ isSidebarOpen: open }),
      
      setTheme: (theme) => set({ theme }),
      
      setError: (error) => set({ error }),
      
      clearError: () => set({ error: null }),

      reset: () => set({
        currentProject: null,
        currentGenealogy: null,
        isLoading: false,
        error: null,
      }),
    }),
    {
      name: 'genealogy-app-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // 只持久化这些字段
        recentProjects: state.recentProjects,
        recentGenealogies: state.recentGenealogies,
        isSidebarOpen: state.isSidebarOpen,
        theme: state.theme,
      }),
    }
  )
);

// 选择器 hooks
export const useCurrentProject = () => useAppStore(state => state.currentProject);
export const useCurrentGenealogy = () => useAppStore(state => state.currentGenealogy);
export const useRecentProjects = () => useAppStore(state => state.recentProjects);
export const useRecentGenealogies = () => useAppStore(state => state.recentGenealogies);
export const useIsLoading = () => useAppStore(state => state.isLoading);
export const useIsSidebarOpen = () => useAppStore(state => state.isSidebarOpen);
export const useTheme = () => useAppStore(state => state.theme);
export const useError = () => useAppStore(state => state.error);

// 过滤状态接口（用于搜索和过滤功能）
interface FilterState {
  // 人员过滤
  personFilters: {
    gender: string[];
    ageRange: [number, number] | null;
    isLiving: boolean | null;
    location: string[];
  };
  
  // 事件过滤
  eventFilters: {
    types: string[];
    dateRange: [Date, Date] | null;
    location: string[];
  };
  
  // 搜索状态
  searchQuery: string;
  searchType: 'all' | 'person' | 'family' | 'event' | 'media';
  
  // Actions
  setPersonFilters: (filters: Partial<FilterState['personFilters']>) => void;
  setEventFilters: (filters: Partial<FilterState['eventFilters']>) => void;
  setSearchQuery: (query: string) => void;
  setSearchType: (type: FilterState['searchType']) => void;
  clearFilters: () => void;
}

// 创建过滤状态 store
export const useFilterStore = create<FilterState>((set) => ({
  // 初始状态
  personFilters: {
    gender: [],
    ageRange: null,
    isLiving: null,
    location: [],
  },
  eventFilters: {
    types: [],
    dateRange: null,
    location: [],
  },
  searchQuery: '',
  searchType: 'all',

  // Actions
  setPersonFilters: (filters) =>
    set((state) => ({
      personFilters: { ...state.personFilters, ...filters },
    })),

  setEventFilters: (filters) =>
    set((state) => ({
      eventFilters: { ...state.eventFilters, ...filters },
    })),

  setSearchQuery: (query) => set({ searchQuery: query }),
  
  setSearchType: (type) => set({ searchType: type }),

  clearFilters: () =>
    set({
      personFilters: {
        gender: [],
        ageRange: null,
        isLiving: null,
        location: [],
      },
      eventFilters: {
        types: [],
        dateRange: null,
        location: [],
      },
      searchQuery: '',
      searchType: 'all',
    }),
}));

// 选择器 hooks
export const usePersonFilters = () => useFilterStore(state => state.personFilters);
export const useEventFilters = () => useFilterStore(state => state.eventFilters);
export const useSearchQuery = () => useFilterStore(state => state.searchQuery);
export const useSearchType = () => useFilterStore(state => state.searchType);