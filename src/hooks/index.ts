/**
 * Hooks 入口文件
 * 
 * 导出所有自定义 hooks，便于在应用中使用
 */

// 项目管理 hooks
export {
  useProjects,
  useProject,
  useSearchProjects,
  useCreateProject,
  useUpdateProject,
  useDeleteProject,
  useUpdateProjectLastOpened,
  projectKeys,
} from './useProjects';

// 族谱管理 hooks
export {
  useGenealogies,
  useGenealogy,
  useSearchGenealogies,
  useCreateGenealogy,
  useUpdateGenealogy,
  useDeleteGenealogy,
  useCloneGenealogy,
  useUpdateGenealogyLastOpened,
  genealogyKeys,
} from './useGenealogies';

// 人员管理 hooks
export {
  usePersons,
  usePerson,
  usePersonRelationships,
  useCreatePerson,
  useUpdatePerson,
  useDeletePerson,
  personKeys,
} from './usePersons';

// 搜索功能 hooks
export {
  useGlobalSearch,
  useSearchPersons,
  useSearchFamilies,
  useSearchEvents,
  useSearchSuggestions,
  useSearchByLocation,
  useSearchByDateRange,
  useAdvancedPersonSearch,
  useFilteredSearch,
  searchKeys,
} from './useSearch';

// 统计功能 hooks
export {
  useOverviewStats,
  useFamilyStats,
  useMediaStats,
  useEventTypeStats,
  useBirthTrends,
  useAgeDistribution,
  useLocationStats,
  useGrowthTrends,
  statsKeys,
} from './useStats';

// 通用工具 hooks
export { useTauriApi } from '../context/TauriContext';
export {
  useAppStore,
  useCurrentProject,
  useCurrentGenealogy,
  useRecentProjects,
  useRecentGenealogies,
  useIsLoading,
  useIsSidebarOpen,
  useTheme,
  useError,
  useFilterStore,
  usePersonFilters,
  useEventFilters,
  useSearchQuery,
  useSearchType,
} from '../store';