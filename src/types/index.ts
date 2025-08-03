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
  // 兼容字段 - 用于向后兼容
  database_path?: string;
  last_opened_at?: DateTime;
  total_genealogies?: number;
  total_persons?: number;
  total_families?: number;
  total_events?: number;
  total_media?: number;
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
  // 兼容字段
  is_main?: boolean; // 是否为主族谱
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
export type Privacy = 'Public' | 'Family' | 'Private';
export type GenerationMethod = 'auto' | 'manual' | 'paternal' | 'maternal';

export interface Person {
  id: UUID;
  genealogy_id: UUID;
  first_name: string;
  last_name: string;
  middle_name?: string;
  courtesy_name?: string; // 字号，如"字奎山"
  aliases: string[]; // 别名列表
  generation?: number; // 世代，如第五世为5
  generation_method?: GenerationMethod; // 世代确定方式
  generation_notes?: string; // 世代备注，解释特殊情况
  birth_order?: number; // 排行：1=长子，2=次子
  birth_order_text?: string; // 排行文本："长子"、"次子"、"长女"
  adoption_status?: 'biological' | 'adopted_in' | 'adopted_out'; // 出嗣承嗣状态
  adoption_from_person_id?: UUID; // 承嗣来源
  adoption_to_person_id?: UUID; // 出嗣去向
  adoption_notes?: string; // 出嗣/承嗣备注
  residence?: string; // 居住地
  married_out_to?: string; // 女性外嫁到哪个家族
  gender: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_year_text?: string; // 模糊年代文本，如"明朝末年"
  death_year_text?: string; // 模糊年代文本
  birth_place?: string;
  death_place?: string;
  occupation?: string;
  biography?: string;
  avatar?: string;
  is_living: boolean;
  privacy: Privacy;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreatePersonInput {
  genealogy_id: UUID;
  first_name: string;
  last_name: string;
  middle_name?: string;
  courtesy_name?: string; // 字号
  aliases?: string[]; // 别名列表
  generation?: number; // 世代
  generation_method?: GenerationMethod; // 世代确定方式
  generation_notes?: string; // 世代备注
  birth_order?: number; // 排行：1=长子，2=次子
  birth_order_text?: string; // 排行文本："长子"、"次子"、"长女"
  adoption_status?: 'biological' | 'adopted_in' | 'adopted_out'; // 出嗣承嗣状态
  adoption_from_person_id?: UUID; // 承嗣来源
  adoption_to_person_id?: UUID; // 出嗣去向
  adoption_notes?: string; // 出嗣/承嗣备注
  residence?: string; // 居住地
  married_out_to?: string; // 女性外嫁到哪个家族
  gender: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_year_text?: string; // 模糊年代文本
  death_year_text?: string; // 模糊年代文本
  birth_place?: string;
  death_place?: string;
  occupation?: string;
  biography?: string;
  avatar?: string;
  is_living: boolean;
  privacy: Privacy;
}

export interface UpdatePersonInput {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  courtesy_name?: string; // 字号
  aliases?: string[]; // 别名列表
  generation?: number; // 世代
  generation_method?: GenerationMethod; // 世代确定方式
  generation_notes?: string; // 世代备注
  birth_order?: number; // 排行：1=长子，2=次子
  birth_order_text?: string; // 排行文本："长子"、"次子"、"长女"
  adoption_status?: 'biological' | 'adopted_in' | 'adopted_out'; // 出嗣承嗣状态
  adoption_from_person_id?: UUID; // 承嗣来源
  adoption_to_person_id?: UUID; // 出嗣去向
  adoption_notes?: string; // 出嗣/承嗣备注
  residence?: string; // 居住地
  married_out_to?: string; // 女性外嫁到哪个家族
  gender?: Gender;
  birth_date?: DateTime;
  death_date?: DateTime;
  birth_year_text?: string; // 模糊年代文本
  death_year_text?: string; // 模糊年代文本
  birth_place?: string;
  death_place?: string;
  occupation?: string;
  biography?: string;
  avatar?: string;
  is_living?: boolean;
  privacy?: Privacy;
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

// 配偶关系类型
export type MarriageType = 'primary' | 'secondary' | 'concubine';

export interface SpouseRelationship {
  id: UUID;
  genealogy_id: UUID;
  husband_id: UUID;
  wife_id: UUID;
  marriage_order: number; // 1=正室，2=继室，3=侧室
  marriage_type: MarriageType;
  marriage_date?: DateTime;
  marriage_date_text?: string; // 模糊日期文本
  divorce_date?: DateTime;
  death_end_date?: DateTime; // 因死亡结束的婚姻
  notes?: string;
  created_at: DateTime;
  updated_at: DateTime;
}

export interface CreateSpouseRelationshipInput {
  genealogy_id: UUID;
  husband_id: UUID;
  wife_id: UUID;
  marriage_order?: number;
  marriage_type?: MarriageType;
  marriage_date?: DateTime;
  marriage_date_text?: string;
  divorce_date?: DateTime;
  death_end_date?: DateTime;
  notes?: string;
}

export interface UpdateSpouseRelationshipInput {
  marriage_order?: number;
  marriage_type?: MarriageType;
  marriage_date?: DateTime;
  marriage_date_text?: string;
  divorce_date?: DateTime;
  death_end_date?: DateTime;
  notes?: string;
}

// 辈分管理类型
export interface GenerationSchema {
  id: UUID;
  genealogy_id: UUID;
  generation_number: number; // 世代编号：1、2、3...
  generation_character?: string; // 辈分字："联"、"世"、"树"、"德"等
  generation_name?: string; // 世代名称："第一世"、"第二世"
  notes?: string;
  created_at: DateTime;
}

export interface CreateGenerationSchemaInput {
  genealogy_id: UUID;
  generation_number: number;
  generation_character?: string;
  generation_name?: string;
  notes?: string;
}

export interface UpdateGenerationSchemaInput {
  generation_character?: string;
  generation_name?: string;
  notes?: string;
}

// 完整辈分序列
export interface GenerationSequence {
  genealogy_id: UUID;
  generations: GenerationSchema[];
  sequence_text: string; // 完整的辈分字序列，如"联世树德大万代兴发长"
}

// 错误类型
export interface ApiError {
  message: string;
  code?: string;
}