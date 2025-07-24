// API响应类型定义
export interface ApiResponse<T = any> {
  data?: T;
  context: ResponseContext;
}

export interface ResponseContext {
  success: boolean;
  code: string;
  message: string;
  extra?: any;
}

export interface PaginatedData<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<PaginatedData<T>> {}

// 数据库模型类型
export interface User {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  personId?: string;
  role: 'ADMIN' | 'EDITOR' | 'VIEWER';
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
  person?: Person;
}

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN';
  birthDate?: string;
  deathDate?: string;
  birthPlace?: string;
  deathPlace?: string;
  occupation?: string;
  biography?: string;
  avatar?: string;
  isLiving: boolean;
  privacy: 'PUBLIC' | 'FAMILY' | 'PRIVATE';
  createdAt: string;
  updatedAt: string;
  // 关系数据
  relationships?: Relationship[];
  families?: Family[];
  events?: Event[];
  media?: Media[];
}

export interface Relationship {
  id: string;
  person1Id: string;
  person2Id: string;
  relationshipType: 'PARENT' | 'CHILD' | 'SPOUSE' | 'SIBLING' | 'GRANDPARENT' | 'GRANDCHILD' | 'UNCLE_AUNT' | 'NEPHEW_NIECE' | 'COUSIN';
  startDate?: string;
  endDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  person1?: Person;
  person2?: Person;
}

export interface Family {
  id: string;
  familyName: string;
  description?: string;
  foundedDate?: string;
  origin?: string;
  motto?: string;
  coatOfArms?: string;
  privacy: 'PUBLIC' | 'FAMILY' | 'PRIVATE';
  createdAt: string;
  updatedAt: string;
  members?: FamilyMember[];
  media?: Media[];
  totalMembers?: number;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  personId: string;
  role: 'HEAD' | 'MEMBER' | 'GUEST';
  joinedDate?: string;
  notes?: string;
  createdAt: string;
  family?: Family;
  person?: Person;
}

export interface Event {
  id: string;
  personId: string;
  eventType: 'BIRTH' | 'DEATH' | 'MARRIAGE' | 'DIVORCE' | 'BAPTISM' | 'GRADUATION' | 'EMPLOYMENT' | 'MIGRATION' | 'MILITARY' | 'OTHER';
  title: string;
  description?: string;
  eventDate?: string;
  location?: string;
  source?: string;
  certainty: 'CERTAIN' | 'PROBABLE' | 'POSSIBLE';
  createdAt: string;
  updatedAt: string;
  person?: Person;
  media?: Media[];
}

export interface Media {
  id: string;
  personId?: string;
  eventId?: string;
  familyId?: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  mediaType: 'PHOTO' | 'DOCUMENT' | 'VIDEO' | 'AUDIO';
  title?: string;
  description?: string;
  captureDate?: string;
  uploadedBy: string;
  privacy: 'PUBLIC' | 'FAMILY' | 'PRIVATE';
  createdAt: string;
  updatedAt: string;
  person?: Person;
  event?: Event;
  family?: Family;
}

// 查询参数类型
export interface PersonFilters {
  page?: number;
  limit?: number;
  search?: string;
  familyId?: string;
  isLiving?: boolean;
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN';
}

export interface FamilyFilters {
  page?: number;
  limit?: number;
  search?: string;
}

export interface EventFilters {
  page?: number;
  limit?: number;
  personId?: string;
  eventType?: Event['eventType'];
  startDate?: string;
  endDate?: string;
}

// 家族树节点类型
export interface FamilyTreeNode {
  person: Person;
  relationships: {
    spouses: Person[];
    children: Person[];
    parents: Person[];
  };
  generation: number;
}

export interface FamilyTreeData {
  rootPerson: Person;
  tree: FamilyTreeNode[];
}

// 创建/更新请求类型
export interface CreatePersonRequest {
  firstName: string;
  lastName: string;
  middleName?: string;
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN';
  birthDate?: string;
  deathDate?: string;
  birthPlace?: string;
  deathPlace?: string;
  occupation?: string;
  biography?: string;
  avatar?: string;
  isLiving?: boolean;
  privacy?: 'PUBLIC' | 'FAMILY' | 'PRIVATE';
}

export interface UpdatePersonRequest extends Partial<CreatePersonRequest> {}

export interface CreateFamilyRequest {
  familyName: string;
  description?: string;
  foundedDate?: string;
  origin?: string;
  motto?: string;
  coatOfArms?: string;
  privacy?: 'PUBLIC' | 'FAMILY' | 'PRIVATE';
}

export interface UpdateFamilyRequest extends Partial<CreateFamilyRequest> {}

export interface CreateRelationshipRequest {
  person1Id: string;
  person2Id: string;
  relationshipType: Relationship['relationshipType'];
  startDate?: string;
  endDate?: string;
  notes?: string;
}

export interface UpdateRelationshipRequest extends Partial<CreateRelationshipRequest> {}

export interface CreateEventRequest {
  personId: string;
  eventType: Event['eventType'];
  title: string;
  description?: string;
  eventDate?: string;
  location?: string;
  source?: string;
  certainty?: 'CERTAIN' | 'PROBABLE' | 'POSSIBLE';
}

export interface UpdateEventRequest extends Partial<CreateEventRequest> {}

export interface AddFamilyMemberRequest {
  personId: string;
  role?: 'HEAD' | 'MEMBER' | 'GUEST';
  joinedDate?: string;
  notes?: string;
}

// 认证相关类型
export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}