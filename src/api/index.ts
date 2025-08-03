/**
 * Tauri API 封装层
 * 
 * 封装与后端 Rust 命令的通信，提供类型安全的 API 接口
 */

import { invoke } from '@tauri-apps/api/core';
import type {
  Project,
  CreateProjectInput,
  UpdateProjectInput,
  Genealogy,
  CreateGenealogyInput,
  UpdateGenealogyInput,
  Person,
  CreatePersonInput,
  UpdatePersonInput,
  Relationship,
  CreateRelationshipInput,
  Event,
  CreateEventInput,
  UpdateEventInput,
  Family,
  CreateFamilyInput,
  UpdateFamilyInput,
  Media,
  CreateMediaInput,
  SearchResult,
  SearchSuggestion,
  OverviewStats,
  FamilyStats,
  MediaStats,
  FamilyTreeNode,
  RelationshipPath,
  TreeDirection,
  SpouseRelationship,
  CreateSpouseRelationshipInput,
  UpdateSpouseRelationshipInput,
  GenerationSchema,
  CreateGenerationSchemaInput,
  UpdateGenerationSchemaInput,
  GenerationSequence,
  UUID,
} from '../types';

/**
 * 项目管理 API
 */
export const projectApi = {
  /**
   * 创建新项目
   */
  async create(input: CreateProjectInput): Promise<Project> {
    return invoke('create_project', { 
      name: input.name, 
      description: input.description 
    });
  },

  /**
   * 获取所有项目
   */
  async getAll(): Promise<Project[]> {
    return invoke('get_projects');
  },

  /**
   * 根据 ID 获取项目
   */
  async getById(id: UUID): Promise<Project> {
    return invoke('get_project', { id });
  },

  /**
   * 更新项目
   */
  async update(id: UUID, input: UpdateProjectInput): Promise<Project> {
    return invoke('update_project', { id, request: input });
  },

  /**
   * 删除项目
   */
  async delete(id: UUID): Promise<void> {
    return invoke('delete_project', { id });
  },

  /**
   * 搜索项目
   */
  async search(query: string): Promise<Project[]> {
    return invoke('search_projects', { query });
  },

  /**
   * 更新项目最后打开时间
   */
  async updateLastOpened(id: UUID): Promise<void> {
    return invoke('update_project_last_opened', { id });
  },

  /**
   * 获取项目下的所有族谱
   */
  async getGenealogies(projectId: UUID): Promise<Genealogy[]> {
    return invoke('get_genealogies', { projectId: projectId });
  },
};

/**
 * 族谱管理 API
 */
export const genealogyApi = {
  /**
   * 在项目中创建新族谱
   */
  async create(projectId: UUID, input: CreateGenealogyInput): Promise<Genealogy> {
    return invoke('create_genealogy', { 
      projectId: projectId, 
      name: input.name, 
      description: input.description 
    });
  },

  /**
   * 获取项目下的所有族谱
   */
  async getByProject(projectId: UUID): Promise<Genealogy[]> {
    return invoke('get_genealogies', { projectId: projectId });
  },

  /**
   * 根据 ID 获取族谱
   */
  async getById(id: UUID): Promise<Genealogy> {
    return invoke('get_genealogy', { id });
  },

  /**
   * 更新族谱
   */
  async update(id: UUID, input: UpdateGenealogyInput): Promise<Genealogy> {
    return invoke('update_genealogy', { id, input });
  },

  /**
   * 删除族谱
   */
  async delete(id: UUID): Promise<void> {
    return invoke('delete_genealogy', { id });
  },

  /**
   * 克隆族谱
   */
  async clone(id: UUID, newName: string): Promise<Genealogy> {
    return invoke('clone_genealogy', { id, new_name: newName });
  },

  /**
   * 搜索族谱
   */
  async search(projectId: UUID, query: string): Promise<Genealogy[]> {
    return invoke('search_genealogies', { project_id: projectId, query });
  },

  /**
   * 更新族谱最后打开时间
   */
  async updateLastOpened(id: UUID): Promise<void> {
    return invoke('update_genealogy_last_opened', { id });
  },
};

/**
 * 人员管理 API
 */
export const personApi = {
  /**
   * 创建新人员
   */
  async create(genealogyId: UUID, input: CreatePersonInput): Promise<Person> {
    return invoke('create_person', { genealogyId, input });
  },

  /**
   * 获取族谱下的所有人员
   */
  async getByGenealogy(genealogyId: UUID): Promise<Person[]> {
    return invoke('get_persons', { genealogyId });
  },

  /**
   * 根据 ID 获取人员
   */
  async getById(genealogyId: UUID, id: UUID): Promise<Person> {
    return invoke('get_person', { genealogyId, id });
  },

  /**
   * 更新人员信息
   */
  async update(genealogyId: UUID, id: UUID, input: UpdatePersonInput): Promise<Person> {
    return invoke('update_person', { genealogyId, id, input });
  },

  /**
   * 删除人员
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_person', { genealogyId, id });
  },

  /**
   * 获取人员的关系
   */
  async getRelationships(genealogyId: UUID, personId: UUID): Promise<Relationship[]> {
    return invoke('get_person_relationships', { genealogyId, personId });
  },
};

/**
 * 关系管理 API
 */
export const relationshipApi = {
  /**
   * 创建新关系
   */
  async create(genealogyId: UUID, input: CreateRelationshipInput): Promise<Relationship> {
    return invoke('create_relationship', { genealogyId, input });
  },

  /**
   * 获取族谱下的所有关系
   */
  async getByGenealogy(genealogyId: UUID): Promise<Relationship[]> {
    return invoke('get_relationships', { genealogyId });
  },

  /**
   * 根据 ID 获取关系
   */
  async getById(genealogyId: UUID, id: UUID): Promise<Relationship> {
    return invoke('get_relationship', { genealogyId, id });
  },

  /**
   * 删除关系
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_relationship', { genealogyId, id });
  },
};

/**
 * 事件管理 API
 */
export const eventApi = {
  /**
   * 创建新事件
   */
  async create(genealogyId: UUID, input: CreateEventInput): Promise<Event> {
    return invoke('create_event', { genealogyId, input });
  },

  /**
   * 获取族谱下的所有事件
   */
  async getByGenealogy(genealogyId: UUID): Promise<Event[]> {
    return invoke('get_events', { genealogyId });
  },

  /**
   * 根据人员获取事件
   */
  async getByPerson(genealogyId: UUID, personId: UUID): Promise<Event[]> {
    return invoke('get_person_events', { genealogyId, personId });
  },

  /**
   * 根据家庭获取事件
   */
  async getByFamily(genealogyId: UUID, familyId: UUID): Promise<Event[]> {
    return invoke('get_family_events', { genealogyId, familyId });
  },

  /**
   * 根据 ID 获取事件
   */
  async getById(genealogyId: UUID, id: UUID): Promise<Event> {
    return invoke('get_event', { genealogyId, id });
  },

  /**
   * 更新事件
   */
  async update(genealogyId: UUID, id: UUID, input: UpdateEventInput): Promise<Event> {
    return invoke('update_event', { genealogyId, id, input });
  },

  /**
   * 删除事件
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_event', { genealogyId, id });
  },

  /**
   * 按事件类型过滤
   */
  async getByType(genealogyId: UUID, eventType: string): Promise<Event[]> {
    return invoke('get_events_by_type', { genealogyId, eventType });
  },

  /**
   * 获取事件时间线
   */
  async getTimeline(genealogyId: UUID): Promise<Event[]> {
    return invoke('get_event_timeline', { genealogyId });
  },
};

/**
 * 家庭管理 API
 */
export const familyApi = {
  /**
   * 创建新家庭
   */
  async create(genealogyId: UUID, input: CreateFamilyInput): Promise<Family> {
    return invoke('create_family', { genealogyId, input });
  },

  /**
   * 获取族谱下的所有家庭
   */
  async getByGenealogy(genealogyId: UUID): Promise<Family[]> {
    return invoke('get_families', { genealogyId });
  },

  /**
   * 根据 ID 获取家庭
   */
  async getById(genealogyId: UUID, id: UUID): Promise<Family> {
    return invoke('get_family', { genealogyId, id });
  },

  /**
   * 更新家庭信息
   */
  async update(genealogyId: UUID, id: UUID, input: UpdateFamilyInput): Promise<Family> {
    return invoke('update_family', { genealogyId, id, input });
  },

  /**
   * 删除家庭
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_family', { genealogyId, id });
  },

  /**
   * 添加家庭成员
   */
  async addMember(genealogyId: UUID, familyId: UUID, personId: UUID, role: string): Promise<void> {
    return invoke('add_family_member', { genealogyId, familyId, personId, role });
  },

  /**
   * 移除家庭成员
   */
  async removeMember(genealogyId: UUID, familyId: UUID, personId: UUID): Promise<void> {
    return invoke('remove_family_member', { genealogyId, familyId, personId });
  },

  /**
   * 获取家庭成员
   */
  async getMembers(genealogyId: UUID, familyId: UUID): Promise<Person[]> {
    return invoke('get_family_members', { genealogyId, familyId });
  },
};

/**
 * 媒体管理 API
 */
export const mediaApi = {
  /**
   * 创建新媒体记录
   */
  async create(genealogyId: UUID, input: CreateMediaInput): Promise<Media> {
    return invoke('create_media', { genealogyId, input });
  },

  /**
   * 获取族谱下的所有媒体
   */
  async getByGenealogy(genealogyId: UUID): Promise<Media[]> {
    return invoke('get_media', { genealogyId });
  },

  /**
   * 根据人员获取媒体
   */
  async getByPerson(genealogyId: UUID, personId: UUID): Promise<Media[]> {
    return invoke('get_person_media', { genealogyId, personId });
  },

  /**
   * 根据事件获取媒体
   */
  async getByEvent(genealogyId: UUID, eventId: UUID): Promise<Media[]> {
    return invoke('get_event_media', { genealogyId, eventId });
  },

  /**
   * 根据 ID 获取媒体
   */
  async getById(genealogyId: UUID, id: UUID): Promise<Media> {
    return invoke('get_media_item', { genealogyId, id });
  },

  /**
   * 删除媒体
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_media', { genealogyId, id });
  },
};

/**
 * 搜索 API
 */
export const searchApi = {
  /**
   * 全局搜索
   */
  async global(
    genealogyId: UUID,
    query: string,
    searchType?: string,
    limit?: number
  ): Promise<SearchResult> {
    return invoke('global_search', { genealogyId, query, searchType, limit });
  },

  /**
   * 搜索人员
   */
  async persons(genealogyId: UUID, query: string, limit?: number): Promise<Person[]> {
    return invoke('search_persons', { genealogyId, query, limit });
  },

  /**
   * 搜索家庭
   */
  async families(genealogyId: UUID, query: string, limit?: number): Promise<Family[]> {
    return invoke('search_families', { genealogyId, query, limit });
  },

  /**
   * 搜索事件
   */
  async events(genealogyId: UUID, query: string, limit?: number): Promise<Event[]> {
    return invoke('search_events', { genealogyId, query, limit });
  },

  /**
   * 获取搜索建议
   */
  async suggestions(genealogyId: UUID, query: string, limit?: number): Promise<SearchSuggestion[]> {
    return invoke('get_search_suggestions', { genealogyId, query, limit });
  },

  /**
   * 按地理位置搜索
   */
  async byLocation(genealogyId: UUID, location: string): Promise<SearchResult> {
    return invoke('search_by_location', { genealogyId, location });
  },

  /**
   * 按日期范围搜索
   */
  async byDateRange(genealogyId: UUID, startDate: string, endDate: string): Promise<SearchResult> {
    return invoke('search_by_date_range', { genealogyId, startDate, endDate });
  },

  /**
   * 高级人员搜索
   */
  async advancedPersonSearch(
    genealogyId: UUID,
    firstName?: string,
    lastName?: string,
    birthYear?: number,
    deathYear?: number,
    location?: string,
    isLiving?: boolean
  ): Promise<Person[]> {
    return invoke('advanced_person_search', {
      genealogyId,
      firstName,
      lastName,
      birthYear,
      deathYear,
      location,
      isLiving,
    });
  },
};

/**
 * 统计 API
 */
export const statsApi = {
  /**
   * 获取概览统计
   */
  async getOverview(genealogyId: UUID): Promise<OverviewStats> {
    return invoke('get_overview_stats', { genealogyId });
  },

  /**
   * 获取家庭统计
   */
  async getFamily(genealogyId: UUID, familyId: UUID): Promise<FamilyStats> {
    return invoke('get_family_stats', { genealogyId, familyId });
  },

  /**
   * 获取媒体统计
   */
  async getMedia(genealogyId: UUID): Promise<MediaStats> {
    return invoke('get_media_stats', { genealogyId });
  },

  /**
   * 获取事件类型统计
   */
  async getEventTypes(genealogyId: UUID): Promise<any[]> {
    return invoke('get_event_type_stats', { genealogyId });
  },

  /**
   * 获取出生趋势
   */
  async getBirthTrends(genealogyId: UUID): Promise<any[]> {
    return invoke('get_birth_trends', { genealogyId });
  },

  /**
   * 获取年龄分布
   */
  async getAgeDistribution(genealogyId: UUID): Promise<any[]> {
    return invoke('get_age_distribution', { genealogyId });
  },

  /**
   * 获取地理位置统计
   */
  async getLocationStats(genealogyId: UUID): Promise<any[]> {
    return invoke('get_location_stats', { genealogyId });
  },

  /**
   * 获取增长趋势
   */
  async getGrowthTrends(genealogyId: UUID): Promise<any[]> {
    return invoke('get_growth_trends', { genealogyId });
  },
};

/**
 * 家族树 API
 */
export const familyTreeApi = {
  /**
   * 构建家族树
   */
  async build(
    genealogyId: UUID,
    rootPersonId: UUID,
    generations: number,
    direction: TreeDirection
  ): Promise<FamilyTreeNode> {
    return invoke('build_family_tree', { genealogyId, rootPersonId, generations, direction });
  },

  /**
   * 查找最短关系路径
   */
  async findShortestPath(
    genealogyId: UUID,
    person1Id: UUID,
    person2Id: UUID
  ): Promise<RelationshipPath[]> {
    return invoke('find_shortest_path', { genealogyId, person1Id, person2Id });
  },

  /**
   * 查找共同祖先
   */
  async findCommonAncestors(
    genealogyId: UUID,
    person1Id: UUID,
    person2Id: UUID,
    maxGenerations: number
  ): Promise<Person[]> {
    return invoke('find_common_ancestors', { genealogyId, person1Id, person2Id, maxGenerations });
  },
};

/**
 * 导出 API
 */
export const exportApi = {
  /**
   * 导出为 HTML
   */
  async toHtml(genealogyId: UUID, outputPath: string): Promise<string> {
    return invoke('export_html', { genealogyId, outputPath });
  },

  /**
   * 导出为 PDF
   */
  async toPdf(genealogyId: UUID, template: string, outputPath: string): Promise<string> {
    return invoke('export_pdf', { genealogyId, template, outputPath });
  },

  /**
   * 导出为 GEDCOM
   */
  async toGedcom(genealogyId: UUID, outputPath: string): Promise<string> {
    return invoke('export_gedcom', { genealogyId, outputPath });
  },

  /**
   * 从 GEDCOM 导入
   */
  async fromGedcom(genealogyId: UUID, filePath: string): Promise<any> {
    return invoke('import_gedcom', { genealogyId, filePath });
  },
};

/**
 * 配偶关系管理 API
 */
export const spouseRelationshipApi = {
  /**
   * 创建配偶关系
   */
  async create(input: CreateSpouseRelationshipInput): Promise<SpouseRelationship> {
    return invoke('create_spouse_relationship', { input });
  },

  /**
   * 获取族谱下的所有配偶关系
   */
  async getByGenealogy(genealogyId: UUID): Promise<SpouseRelationship[]> {
    return invoke('get_spouse_relationships', { genealogyId });
  },

  /**
   * 获取特定人员的配偶关系
   */
  async getByPerson(genealogyId: UUID, personId: UUID): Promise<SpouseRelationship[]> {
    return invoke('get_person_spouse_relationships', { genealogyId, personId });
  },

  /**
   * 根据ID获取配偶关系
   */
  async getById(genealogyId: UUID, id: UUID): Promise<SpouseRelationship> {
    return invoke('get_spouse_relationship', { genealogyId, id });
  },

  /**
   * 更新配偶关系
   */
  async update(genealogyId: UUID, id: UUID, input: UpdateSpouseRelationshipInput): Promise<SpouseRelationship> {
    return invoke('update_spouse_relationship', { genealogyId, id, input });
  },

  /**
   * 删除配偶关系
   */
  async delete(genealogyId: UUID, id: UUID): Promise<void> {
    return invoke('delete_spouse_relationship', { genealogyId, id });
  },
};

/**
 * 辈分管理 API
 */
export const generationSchemaApi = {
  /**
   * 创建辈分记录
   */
  async create(input: CreateGenerationSchemaInput): Promise<GenerationSchema> {
    return invoke('create_generation_schema', { input });
  },

  /**
   * 获取族谱的辈分序列
   */
  async getSequence(genealogyId: UUID): Promise<GenerationSequence> {
    return invoke('get_generation_sequence', { genealogyId });
  },

  /**
   * 获取族谱下的所有辈分记录
   */
  async getByGenealogy(genealogyId: UUID): Promise<GenerationSchema[]> {
    return invoke('get_generation_schemas', { genealogyId });
  },

  /**
   * 根据世代编号获取辈分记录
   */
  async getByGeneration(genealogyId: UUID, generationNumber: number): Promise<GenerationSchema | null> {
    return invoke('get_generation_schema', { genealogyId, generationNumber });
  },

  /**
   * 更新辈分记录
   */
  async update(genealogyId: UUID, generationNumber: number, input: UpdateGenerationSchemaInput): Promise<GenerationSchema> {
    return invoke('update_generation_schema', { genealogyId, generationNumber, input });
  },

  /**
   * 删除辈分记录
   */
  async delete(genealogyId: UUID, generationNumber: number): Promise<void> {
    return invoke('delete_generation_schema', { genealogyId, generationNumber });
  },

  /**
   * 批量设置辈分序列
   */
  async setSequence(genealogyId: UUID, sequenceText: string): Promise<GenerationSequence> {
    return invoke('set_generation_sequence', { genealogyId, sequenceText });
  },
};