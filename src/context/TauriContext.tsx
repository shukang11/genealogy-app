/**
 * React Context 提供应用全局状态和 API 访问
 */

import { createContext, useContext, ReactNode, useEffect } from 'react';
import { SWRConfig } from 'swr';
import { ProjectProvider } from './ProjectContext';
import { printAppDataDir } from '../lib/utils';
import { 
  projectApi,
  genealogyApi,
  personApi,
  relationshipApi,
  eventApi,
  familyApi,
  mediaApi,
  searchApi,
  statsApi,
  familyTreeApi,
  exportApi
} from '../api';

// SWR 配置
const swrConfig = {
  refreshInterval: 0, // 禁用自动刷新，族谱数据变化较少
  revalidateOnFocus: false, // 禁用焦点时重新验证
  revalidateOnReconnect: true, // 重连时重新验证
  shouldRetryOnError: true, // 错误时重试
  errorRetryCount: 3, // 最多重试 3 次
  errorRetryInterval: 1000, // 重试间隔 1 秒
  dedupingInterval: 30000, // 30 秒内相同请求去重
  onError: (error: Error) => {
    console.error('SWR Error:', error);
    // 这里可以添加全局错误处理逻辑
  },
  onSuccess: (_data: any, key: string) => {
    // 成功时的回调，可以用于日志记录
    console.log(`SWR Success for key: ${key}`);
  },
};

// Tauri API Context
interface TauriApiContextValue {
  project: typeof projectApi;
  genealogy: typeof genealogyApi;
  person: typeof personApi;
  relationship: typeof relationshipApi;
  event: typeof eventApi;
  family: typeof familyApi;
  media: typeof mediaApi;
  search: typeof searchApi;
  stats: typeof statsApi;
  familyTree: typeof familyTreeApi;
  export: typeof exportApi;
}

const TauriApiContext = createContext<TauriApiContextValue | null>(null);

// Tauri API Provider
export function TauriApiProvider({ children }: { children: ReactNode }) {
  const apiValue: TauriApiContextValue = {
    project: projectApi,
    genealogy: genealogyApi,
    person: personApi,
    relationship: relationshipApi,
    event: eventApi,
    family: familyApi,
    media: mediaApi,
    search: searchApi,
    stats: statsApi,
    familyTree: familyTreeApi,
    export: exportApi,
  };

  return (
    <TauriApiContext.Provider value={apiValue}>
      {children}
    </TauriApiContext.Provider>
  );
}

// Hook 用于访问 Tauri API
export function useTauriApi() {
  const context = useContext(TauriApiContext);
  if (!context) {
    throw new Error('useTauriApi must be used within a TauriApiProvider');
  }
  return context;
}

// 应用根 Provider
export function AppProviders({ children }: { children: ReactNode }) {
  // 在应用启动时打印应用数据目录信息
  useEffect(() => {
    printAppDataDir().catch(error => {
      console.error('Failed to print app data directory on startup:', error);
    });
  }, []);

  return (
    <SWRConfig value={swrConfig}>
      <TauriApiProvider>
        <ProjectProvider>
          {children}
        </ProjectProvider>
      </TauriApiProvider>
    </SWRConfig>
  );
}