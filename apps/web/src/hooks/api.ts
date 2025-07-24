import useSWR, { mutate } from 'swr';
import useSWRMutation from 'swr/mutation';
import type { KeyedMutator } from 'swr';
import { 
  personsApi, 
  familiesApi, 
  relationshipsApi, 
  eventsApi, 
  mediaApi, 
  searchApi, 
  statsApi,
  authApi 
} from '../lib/api';
import type {
  Person,
  Family,
  Relationship,
  Event,
  Media,
  PersonFilters,
  FamilyFilters,
  EventFilters,
  FamilyTreeData,
  CreatePersonRequest,
  UpdatePersonRequest,
  CreateFamilyRequest,
  UpdateFamilyRequest,
  CreateRelationshipRequest,
  UpdateRelationshipRequest,
  CreateEventRequest,
  UpdateEventRequest,
  AddFamilyMemberRequest,
  AuthResponse,
  LoginRequest,
  RegisterRequest
} from '../types/api';

// 认证相关hooks
export function useAuth() {
  const { data, error, isLoading, mutate: revalidate } = useSWR<AuthResponse>(
    'auth/me',
    authApi.me,
    {
      revalidateOnFocus: false,
      shouldRetryOnError: false,
      onError: () => {
        // 认证失败时清除token
        localStorage.removeItem('auth_token');
      }
    }
  );

  const login = async (credentials: LoginRequest) => {
    try {
      const authData = await authApi.login(credentials);
      localStorage.setItem('auth_token', authData.token);
      await revalidate(authData);
      return authData;
    } catch (error) {
      throw error;
    }
  };

  const register = async (userData: RegisterRequest) => {
    try {
      const authData = await authApi.register(userData);
      localStorage.setItem('auth_token', authData.token);
      await revalidate(authData);
      return authData;
    } catch (error) {
      throw error;
    }
  };

  const logout = async () => {
    try {
      await authApi.logout();
      await revalidate(undefined);
    } catch (error) {
      // 即使API调用失败，也要清除本地状态
      localStorage.removeItem('auth_token');
      await revalidate(undefined);
    }
  };

  return {
    user: data?.user,
    token: data?.token,
    isLoading,
    isAuthenticated: !!data?.user && !error,
    error,
    login,
    register,
    logout,
    revalidate
  };
}

// 人员相关hooks
export function usePersons(filters?: PersonFilters) {
  const key = filters ? ['persons', filters] : 'persons';
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => personsApi.getPersons(filters)
  );

  return {
    persons: data?.data || [],
    pagination: data?.pagination,
    isLoading,
    error,
    revalidate
  };
}

export function usePerson(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `persons/${id}` : null,
    () => id ? personsApi.getPerson(id) : null
  );

  return {
    person: data,
    isLoading,
    error,
    revalidate
  };
}

export function useCreatePerson() {
  return useSWRMutation(
    'persons',
    async (key, { arg }: { arg: CreatePersonRequest }) => {
      const newPerson = await personsApi.createPerson(arg);
      // 重新验证相关数据
      mutate((key: string) => key.startsWith('persons'), undefined, { revalidate: true });
      return newPerson;
    }
  );
}

export function useUpdatePerson() {
  return useSWRMutation(
    'persons',
    async (key, { arg }: { arg: { id: string; data: UpdatePersonRequest } }) => {
      const updatedPerson = await personsApi.updatePerson(arg.id, arg.data);
      // 重新验证相关数据
      mutate(`persons/${arg.id}`, updatedPerson, { revalidate: false });
      mutate((key: string) => key.startsWith('persons'), undefined, { revalidate: true });
      return updatedPerson;
    }
  );
}

export function useDeletePerson() {
  return useSWRMutation(
    'persons',
    async (key, { arg }: { arg: string }) => {
      await personsApi.deletePerson(arg);
      // 清除相关缓存
      mutate(`persons/${arg}`, undefined, { revalidate: false });
      mutate((key: string) => key.startsWith('persons'), undefined, { revalidate: true });
    }
  );
}

export function useFamilyTree(personId: string | null, options?: { generations?: number; direction?: 'ancestors' | 'descendants' | 'both' }) {
  const key = personId ? ['persons', personId, 'family-tree', options] : null;
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => personId ? personsApi.getFamilyTree(personId, options) : null
  );

  return {
    familyTree: data,
    isLoading,
    error,
    revalidate
  };
}

// 家庭相关hooks
export function useFamilies(filters?: FamilyFilters) {
  const key = filters ? ['families', filters] : 'families';
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => familiesApi.getFamilies(filters)
  );

  return {
    families: data?.data || [],
    pagination: data?.pagination,
    isLoading,
    error,
    revalidate
  };
}

export function useFamily(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `families/${id}` : null,
    () => id ? familiesApi.getFamily(id) : null
  );

  return {
    family: data,
    isLoading,
    error,
    revalidate
  };
}

export function useCreateFamily() {
  return useSWRMutation(
    'families',
    async (key, { arg }: { arg: CreateFamilyRequest }) => {
      const newFamily = await familiesApi.createFamily(arg);
      mutate((key: string) => key.startsWith('families'), undefined, { revalidate: true });
      return newFamily;
    }
  );
}

export function useUpdateFamily() {
  return useSWRMutation(
    'families',
    async (key, { arg }: { arg: { id: string; data: UpdateFamilyRequest } }) => {
      const updatedFamily = await familiesApi.updateFamily(arg.id, arg.data);
      mutate(`families/${arg.id}`, updatedFamily, { revalidate: false });
      mutate((key: string) => key.startsWith('families'), undefined, { revalidate: true });
      return updatedFamily;
    }
  );
}

export function useDeleteFamily() {
  return useSWRMutation(
    'families',
    async (key, { arg }: { arg: string }) => {
      await familiesApi.deleteFamily(arg);
      mutate(`families/${arg}`, undefined, { revalidate: false });
      mutate((key: string) => key.startsWith('families'), undefined, { revalidate: true });
    }
  );
}

export function useAddFamilyMember() {
  return useSWRMutation(
    'family-members',
    async (key, { arg }: { arg: { familyId: string; data: AddFamilyMemberRequest } }) => {
      const result = await familiesApi.addFamilyMember(arg.familyId, arg.data);
      // 重新验证家庭详情
      mutate(`families/${arg.familyId}`, undefined, { revalidate: true });
      return result;
    }
  );
}

export function useRemoveFamilyMember() {
  return useSWRMutation(
    'family-members',
    async (key, { arg }: { arg: { familyId: string; personId: string } }) => {
      await familiesApi.removeFamilyMember(arg.familyId, arg.personId);
      mutate(`families/${arg.familyId}`, undefined, { revalidate: true });
    }
  );
}

// 关系相关hooks
export function useRelationships(filters?: { page?: number; limit?: number; person1Id?: string; person2Id?: string }) {
  const key = filters ? ['relationships', filters] : 'relationships';
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => relationshipsApi.getRelationships(filters)
  );

  return {
    relationships: data?.data || [],
    pagination: data?.pagination,
    isLoading,
    error,
    revalidate
  };
}

export function useRelationship(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `relationships/${id}` : null,
    () => id ? relationshipsApi.getRelationship(id) : null
  );

  return {
    relationship: data,
    isLoading,
    error,
    revalidate
  };
}

export function useCreateRelationship() {
  return useSWRMutation(
    'relationships',
    async (key, { arg }: { arg: CreateRelationshipRequest }) => {
      const newRelationship = await relationshipsApi.createRelationship(arg);
      // 重新验证相关人员数据
      mutate(`persons/${arg.person1Id}`, undefined, { revalidate: true });
      mutate(`persons/${arg.person2Id}`, undefined, { revalidate: true });
      mutate((key: string) => key.startsWith('relationships'), undefined, { revalidate: true });
      return newRelationship;
    }
  );
}

export function useUpdateRelationship() {
  return useSWRMutation(
    'relationships',
    async (key, { arg }: { arg: { id: string; data: UpdateRelationshipRequest } }) => {
      const updatedRelationship = await relationshipsApi.updateRelationship(arg.id, arg.data);
      mutate(`relationships/${arg.id}`, updatedRelationship, { revalidate: false });
      mutate((key: string) => key.startsWith('relationships'), undefined, { revalidate: true });
      return updatedRelationship;
    }
  );
}

export function useDeleteRelationship() {
  return useSWRMutation(
    'relationships',
    async (key, { arg }: { arg: string }) => {
      await relationshipsApi.deleteRelationship(arg);
      mutate(`relationships/${arg}`, undefined, { revalidate: false });
      mutate((key: string) => key.startsWith('relationships'), undefined, { revalidate: true });
      // 也需要重新验证相关人员数据
      mutate((key: string) => key.startsWith('persons'), undefined, { revalidate: true });
    }
  );
}

// 事件相关hooks
export function useEvents(filters?: EventFilters) {
  const key = filters ? ['events', filters] : 'events';
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => eventsApi.getEvents(filters)
  );

  return {
    events: data?.data || [],
    pagination: data?.pagination,
    isLoading,
    error,
    revalidate
  };
}

export function useEvent(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `events/${id}` : null,
    () => id ? eventsApi.getEvent(id) : null
  );

  return {
    event: data,
    isLoading,
    error,
    revalidate
  };
}

export function useCreateEvent() {
  return useSWRMutation(
    'events',
    async (key, { arg }: { arg: CreateEventRequest }) => {
      const newEvent = await eventsApi.createEvent(arg);
      // 重新验证相关人员数据
      mutate(`persons/${arg.personId}`, undefined, { revalidate: true });
      mutate((key: string) => key.startsWith('events'), undefined, { revalidate: true });
      return newEvent;
    }
  );
}

export function useUpdateEvent() {
  return useSWRMutation(
    'events',
    async (key, { arg }: { arg: { id: string; data: UpdateEventRequest } }) => {
      const updatedEvent = await eventsApi.updateEvent(arg.id, arg.data);
      mutate(`events/${arg.id}`, updatedEvent, { revalidate: false });
      mutate((key: string) => key.startsWith('events'), undefined, { revalidate: true });
      return updatedEvent;
    }
  );
}

export function useDeleteEvent() {
  return useSWRMutation(
    'events',
    async (key, { arg }: { arg: string }) => {
      await eventsApi.deleteEvent(arg);
      mutate(`events/${arg}`, undefined, { revalidate: false });
      mutate((key: string) => key.startsWith('events'), undefined, { revalidate: true });
    }
  );
}

// 媒体相关hooks
export function useMedia(filters?: { page?: number; limit?: number; personId?: string; eventId?: string; familyId?: string; mediaType?: Media['mediaType'] }) {
  const key = filters ? ['media', filters] : 'media';
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => mediaApi.getMedia(filters)
  );

  return {
    media: data?.data || [],
    pagination: data?.pagination,
    isLoading,
    error,
    revalidate
  };
}

export function useMediaItem(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `media/${id}` : null,
    () => id ? mediaApi.getMediaItem(id) : null
  );

  return {
    mediaItem: data,
    isLoading,
    error,
    revalidate
  };
}

export function useUploadMedia() {
  return useSWRMutation(
    'media',
    async (key, { arg }: { arg: { file: File; data: { personId?: string; eventId?: string; familyId?: string; title?: string; description?: string } } }) => {
      const newMedia = await mediaApi.uploadMedia(arg.file, arg.data);
      mutate((key: string) => key.startsWith('media'), undefined, { revalidate: true });
      return newMedia;
    }
  );
}

export function useDeleteMedia() {
  return useSWRMutation(
    'media',
    async (key, { arg }: { arg: string }) => {
      await mediaApi.deleteMedia(arg);
      mutate(`media/${arg}`, undefined, { revalidate: false });
      mutate((key: string) => key.startsWith('media'), undefined, { revalidate: true });
    }
  );
}

// 搜索相关hooks
export function useSearch(query: string, options?: { page?: number; limit?: number; type?: 'person' | 'family' | 'event' }) {
  const key = query ? ['search', query, options] : null;
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    key,
    () => query ? searchApi.search(query, options) : null
  );

  return {
    results: data,
    isLoading,
    error,
    revalidate
  };
}

// 统计相关hooks
export function useStats() {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    'stats',
    statsApi.getStats
  );

  return {
    stats: data,
    isLoading,
    error,
    revalidate
  };
}

// 工具函数 - 清除所有缓存
export const clearAllCache = () => {
  mutate(() => true, undefined, { revalidate: false });
};

// 工具函数 - 预加载数据
export const preloadPerson = (id: string) => {
  mutate(`persons/${id}`, personsApi.getPerson(id));
};

export const preloadFamily = (id: string) => {
  mutate(`families/${id}`, familiesApi.getFamily(id));
};