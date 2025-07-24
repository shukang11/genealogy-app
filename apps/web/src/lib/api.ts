import ky from 'ky';
import type { 
  ApiResponse, 
  PaginatedResponse,
  Person,
  Family,
  Relationship,
  Event,
  Media,
  FamilyTreeData,
  PersonFilters,
  FamilyFilters,
  EventFilters,
  CreatePersonRequest,
  UpdatePersonRequest,
  CreateFamilyRequest,
  UpdateFamilyRequest,
  CreateRelationshipRequest,
  UpdateRelationshipRequest,
  CreateEventRequest,
  UpdateEventRequest,
  AddFamilyMemberRequest,
  LoginRequest,
  RegisterRequest,
  AuthResponse
} from '../types/api';

// API基础配置
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// 创建ky实例
const api = ky.create({
  prefixUrl: `${API_BASE_URL}/api/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
  hooks: {
    beforeRequest: [
      (request) => {
        // 添加认证token
        const token = localStorage.getItem('auth_token');
        if (token) {
          request.headers.set('Authorization', `Bearer ${token}`);
        }
      }
    ],
    afterResponse: [
      async (request, options, response) => {
        // 处理认证失败
        if (response.status === 401) {
          localStorage.removeItem('auth_token');
          // 可以在这里添加重定向到登录页面的逻辑
          window.location.href = '/login';
        }
        return response;
      }
    ]
  }
});

// 认证API
export const authApi = {
  login: (data: LoginRequest): Promise<AuthResponse> =>
    api.post('auth/login', { json: data }).json<ApiResponse<AuthResponse>>()
      .then(res => res.data!),

  register: (data: RegisterRequest): Promise<AuthResponse> =>
    api.post('auth/register', { json: data }).json<ApiResponse<AuthResponse>>()
      .then(res => res.data!),

  me: (): Promise<AuthResponse> =>
    api.get('auth/me').json<ApiResponse<AuthResponse>>()
      .then(res => res.data!),

  logout: (): Promise<void> =>
    api.post('auth/logout').then(() => {
      localStorage.removeItem('auth_token');
    }),
};

// 人员API
export const personsApi = {
  // 获取人员列表
  getPersons: (filters?: PersonFilters): Promise<PaginatedResponse<Person>['data']> =>
    api.get('persons', { searchParams: filters as any }).json<PaginatedResponse<Person>>()
      .then(res => res.data!),

  // 获取单个人员详情
  getPerson: (id: string): Promise<Person> =>
    api.get(`persons/${id}`).json<ApiResponse<Person>>()
      .then(res => res.data!),

  // 创建人员
  createPerson: (data: CreatePersonRequest): Promise<Person> =>
    api.post('persons', { json: data }).json<ApiResponse<Person>>()
      .then(res => res.data!),

  // 更新人员
  updatePerson: (id: string, data: UpdatePersonRequest): Promise<Person> =>
    api.put(`persons/${id}`, { json: data }).json<ApiResponse<Person>>()
      .then(res => res.data!),

  // 删除人员
  deletePerson: (id: string): Promise<void> =>
    api.delete(`persons/${id}`).then(() => undefined),

  // 获取人员家族树
  getFamilyTree: (id: string, options?: { generations?: number; direction?: 'ancestors' | 'descendants' | 'both' }): Promise<FamilyTreeData> =>
    api.get(`persons/${id}/family-tree`, { searchParams: options as any }).json<ApiResponse<FamilyTreeData>>()
      .then(res => res.data!),
};

// 家庭API
export const familiesApi = {
  // 获取家庭列表
  getFamilies: (filters?: FamilyFilters): Promise<PaginatedResponse<Family>['data']> =>
    api.get('families', { searchParams: filters as any }).json<PaginatedResponse<Family>>()
      .then(res => res.data!),

  // 获取单个家庭详情
  getFamily: (id: string): Promise<Family> =>
    api.get(`families/${id}`).json<ApiResponse<Family>>()
      .then(res => res.data!),

  // 创建家庭
  createFamily: (data: CreateFamilyRequest): Promise<Family> =>
    api.post('families', { json: data }).json<ApiResponse<Family>>()
      .then(res => res.data!),

  // 更新家庭
  updateFamily: (id: string, data: UpdateFamilyRequest): Promise<Family> =>
    api.put(`families/${id}`, { json: data }).json<ApiResponse<Family>>()
      .then(res => res.data!),

  // 删除家庭
  deleteFamily: (id: string): Promise<void> =>
    api.delete(`families/${id}`).then(() => undefined),

  // 添加家庭成员
  addFamilyMember: (familyId: string, data: AddFamilyMemberRequest): Promise<any> =>
    api.post(`families/${familyId}/members`, { json: data }).json<ApiResponse<any>>()
      .then(res => res.data!),

  // 移除家庭成员
  removeFamilyMember: (familyId: string, personId: string): Promise<void> =>
    api.delete(`families/${familyId}/members/${personId}`).then(() => undefined),

  // 更新家庭成员信息
  updateFamilyMember: (familyId: string, personId: string, data: Partial<AddFamilyMemberRequest>): Promise<any> =>
    api.put(`families/${familyId}/members/${personId}`, { json: data }).json<ApiResponse<any>>()
      .then(res => res.data!),
};

// 关系API
export const relationshipsApi = {
  // 获取关系列表
  getRelationships: (filters?: { page?: number; limit?: number; person1Id?: string; person2Id?: string }): Promise<PaginatedResponse<Relationship>['data']> =>
    api.get('relationships', { searchParams: filters as any }).json<PaginatedResponse<Relationship>>()
      .then(res => res.data!),

  // 获取单个关系详情
  getRelationship: (id: string): Promise<Relationship> =>
    api.get(`relationships/${id}`).json<ApiResponse<Relationship>>()
      .then(res => res.data!),

  // 创建关系
  createRelationship: (data: CreateRelationshipRequest): Promise<Relationship> =>
    api.post('relationships', { json: data }).json<ApiResponse<Relationship>>()
      .then(res => res.data!),

  // 更新关系
  updateRelationship: (id: string, data: UpdateRelationshipRequest): Promise<Relationship> =>
    api.put(`relationships/${id}`, { json: data }).json<ApiResponse<Relationship>>()
      .then(res => res.data!),

  // 删除关系
  deleteRelationship: (id: string): Promise<void> =>
    api.delete(`relationships/${id}`).then(() => undefined),
};

// 事件API
export const eventsApi = {
  // 获取事件列表
  getEvents: (filters?: EventFilters): Promise<PaginatedResponse<Event>['data']> =>
    api.get('events', { searchParams: filters as any }).json<PaginatedResponse<Event>>()
      .then(res => res.data!),

  // 获取单个事件详情
  getEvent: (id: string): Promise<Event> =>
    api.get(`events/${id}`).json<ApiResponse<Event>>()
      .then(res => res.data!),

  // 创建事件
  createEvent: (data: CreateEventRequest): Promise<Event> =>
    api.post('events', { json: data }).json<ApiResponse<Event>>()
      .then(res => res.data!),

  // 更新事件
  updateEvent: (id: string, data: UpdateEventRequest): Promise<Event> =>
    api.put(`events/${id}`, { json: data }).json<ApiResponse<Event>>()
      .then(res => res.data!),

  // 删除事件
  deleteEvent: (id: string): Promise<void> =>
    api.delete(`events/${id}`).then(() => undefined),
};

// 媒体API
export const mediaApi = {
  // 获取媒体列表
  getMedia: (filters?: { page?: number; limit?: number; personId?: string; eventId?: string; familyId?: string; mediaType?: Media['mediaType'] }): Promise<PaginatedResponse<Media>['data']> =>
    api.get('media', { searchParams: filters as any }).json<PaginatedResponse<Media>>()
      .then(res => res.data!),

  // 获取单个媒体详情
  getMediaItem: (id: string): Promise<Media> =>
    api.get(`media/${id}`).json<ApiResponse<Media>>()
      .then(res => res.data!),

  // 上传媒体文件
  uploadMedia: (file: File, data: { personId?: string; eventId?: string; familyId?: string; title?: string; description?: string }): Promise<Media> => {
    const formData = new FormData();
    formData.append('file', file);
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined) {
        formData.append(key, value);
      }
    });

    return ky.post(`${API_BASE_URL}/api/v1/media/upload`, {
      body: formData,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
      }
    }).json<ApiResponse<Media>>()
      .then(res => res.data!);
  },

  // 删除媒体
  deleteMedia: (id: string): Promise<void> =>
    api.delete(`media/${id}`).then(() => undefined),
};

// 搜索API
export const searchApi = {
  // 全局搜索
  search: (query: string, options?: { page?: number; limit?: number; type?: 'person' | 'family' | 'event' }): Promise<any> =>
    api.get('search', { searchParams: { query, ...options } }).json<ApiResponse<any>>()
      .then(res => res.data!),
};

// 统计API
export const statsApi = {
  // 获取统计数据
  getStats: (): Promise<any> =>
    api.get('stats').json<ApiResponse<any>>()
      .then(res => res.data!),
};

// 工具函数
export const setAuthToken = (token: string) => {
  localStorage.setItem('auth_token', token);
};

export const getAuthToken = (): string | null => {
  return localStorage.getItem('auth_token');
};

export const removeAuthToken = () => {
  localStorage.removeItem('auth_token');
};