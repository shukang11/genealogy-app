/**
 * 前端类型定义
 * 
 * 定义与后端 Rust 数据结构对应的 TypeScript 类型
 */

// 基础类型
export type UUID = string;
export type DateTime = string; // ISO 8601 格式

// 项目相关类型
export interface Project {
  id: UUID;
  name: string;
  description?: string;
  thumbnail?: string;
  genealogy_count: number;
  total_person_count: number;
  total_family_count: number;
  total_event_count: number;
  total_media_count: number;
  last_opened?: DateTime;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  thumbnail?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  thumbnail?: string;
}

// 族谱相关类型
export interface Genealogy {
  id: UUID;
  project_id: UUID;
  name: string;
  description?: string;
  total_persons: number;
  total_families: number;
  total_events: number;
  total_media: number;
  last_opened?: DateTime;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateGenealogyInput {
  name: string;
  description?: string;
}

export interface UpdateGenealogyInput {
  name?: string;
  description?: string;
}

// 人员相关类型
export type Gender = 'Male' | 'Female' | 'Unknown';

export interface Person {
  id: UUID;
  genealogy_id: UUID;
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  gender: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_place?: string;
  death_place?: string;
  is_living: boolean;
  notes?: string;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreatePersonInput {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  gender: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_place?: string;
  death_place?: string;
  is_living?: boolean;
  notes?: string;
}

export interface UpdatePersonInput {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  gender?: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_place?: string;
  death_place?: string;
  is_living?: boolean;
  notes?: string;
}

// 关系相关类型
export type RelationshipType = 'Parent' | 'Child' | 'Spouse' | 'Sibling' | 'Other';

export interface Relationship {
  id: UUID;
  genealogy_id: UUID;
  person1_id: UUID;
  person2_id: UUID;
  relationship_type: RelationshipType;
  description?: string;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateRelationshipInput {
  person1_id: UUID;
  person2_id: UUID;
  relationship_type: RelationshipType;
  description?: string;
}

// 事件相关类型
export type EventType = 'Birth' | 'Death' | 'Marriage' | 'Divorce' | 'Education' | 'Career' | 'Other';

export interface Event {
  id: UUID;
  genealogy_id: UUID;
  person_id?: UUID;
  family_id?: UUID;
  event_type: EventType;
  title: string;
  description?: string;
  event_date?: DateTime;
  location?: string;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateEventInput {
  person_id?: UUID;
  family_id?: UUID;
  event_type: EventType;
  title: string;
  description?: string;
  event_date?: DateTime;
  location?: string;
}

export interface UpdateEventInput {
  person_id?: UUID;
  family_id?: UUID;
  event_type?: EventType;
  title?: string;
  description?: string;
  event_date?: DateTime;
  location?: string;
}

// 家庭相关类型
export interface Family {
  id: UUID;
  genealogy_id: UUID;
  family_name?: string;
  marriage_date?: DateTime;
  divorce_date?: DateTime;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateFamilyInput {
  family_name?: string;
  marriage_date?: DateTime;
  divorce_date?: DateTime;
}

export interface UpdateFamilyInput {
  family_name?: string;
  marriage_date?: DateTime;
  divorce_date?: DateTime;
}

// 媒体相关类型
export type MediaType = 'Photo' | 'Document' | 'Audio' | 'Video' | 'Other';

export interface Media {
  id: UUID;
  genealogy_id: UUID;
  person_id?: UUID;
  event_id?: UUID;
  family_id?: UUID;
  media_type: MediaType;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type?: string;
  description?: string;
  upload_date: DateTime;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateMediaInput {
  person_id?: UUID;
  event_id?: UUID;
  family_id?: UUID;
  media_type: MediaType;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type?: string;
  description?: string;
}

// 搜索相关类型
export interface SearchResult {
  persons?: Person[];
  families?: Family[];
  events?: Event[];
  media?: Media[];
}

export interface SearchSuggestion {
  type: string;
  text: string;
  count: number;
}

// 统计相关类型
export interface OverviewStats {
  total_persons: number;
  total_families: number;
  total_events: number;
  total_media: number;
  living_persons: number;
  deceased_persons: number;
}

export interface FamilyStats {
  member_count: number;
  generations: number;
  children_count: number;
  avg_age: number;
}

export interface MediaStats {
  total_size: number;
  photo_count: number;
  document_count: number;
  audio_count: number;
  video_count: number;
  other_count: number;
}

// 家族树相关类型
export type TreeDirection = 'ancestors' | 'descendants' | 'both';

export interface FamilyTreeNode {
  person: Person;
  children?: FamilyTreeNode[];
  parents?: FamilyTreeNode[];
  spouse?: Person;
}

export interface RelationshipPath {
  person: Person;
  relationship: string;
}

// API 响应类型
export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
}

// 错误类型
export interface ApiError {
  message: string;
  code?: string;
}