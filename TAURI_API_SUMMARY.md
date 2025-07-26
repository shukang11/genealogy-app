# Tauri API 总结

此文档列出了已实现的所有Tauri命令，用于从JavaScript前端调用Rust后端功能。

## 项目管理 (Project Management)

### `create_project(name: string, description?: string)`
创建新的族谱项目
- **参数**: 项目名称, 可选描述
- **返回**: 项目信息对象

### `get_projects()`
获取所有项目列表
- **返回**: 项目数组

### `get_project(id: string)`
根据ID获取特定项目
- **参数**: 项目ID
- **返回**: 项目信息对象

### `update_project(id: string, request: UpdateProjectRequest)`
更新项目信息
- **参数**: 项目ID, 更新请求对象
- **返回**: 更新后的项目信息

### `delete_project(id: string)`
删除项目
- **参数**: 项目ID

## 族谱管理 (Genealogy Management)

### `create_genealogy(project_id: string, name: string, description?: string)`
在项目中创建新族谱
- **参数**: 项目ID, 族谱名称, 可选描述
- **返回**: 族谱信息对象

### `get_genealogies(project_id: string)`
获取项目中的所有族谱
- **参数**: 项目ID
- **返回**: 族谱数组

### `clone_genealogy(id: string, new_name: string)`
克隆现有族谱
- **参数**: 源族谱ID, 新族谱名称
- **返回**: 新族谱信息对象

## 人员管理 (Person Management)

### `create_person(genealogy_id: string, request: CreatePersonRequest)`
创建新人员
- **参数**: 族谱ID, 人员创建请求
- **返回**: 人员信息对象

### `get_persons(genealogy_id: string)`
获取族谱中所有人员
- **参数**: 族谱ID
- **返回**: 人员数组

### `get_person(genealogy_id: string, id: string)`
获取特定人员信息
- **参数**: 族谱ID, 人员ID
- **返回**: 人员信息对象

### `update_person(genealogy_id: string, id: string, request: UpdatePersonRequest)`
更新人员信息
- **参数**: 族谱ID, 人员ID, 更新请求
- **返回**: 更新后的人员信息

### `delete_person(genealogy_id: string, id: string)`
删除人员
- **参数**: 族谱ID, 人员ID

## 关系管理 (Relationship Management)

### `create_relationship(genealogy_id: string, request: CreateRelationshipRequest)`
创建人员关系
- **参数**: 族谱ID, 关系创建请求
- **返回**: 关系信息对象

### `get_relationships(genealogy_id: string)`
获取所有关系
- **参数**: 族谱ID
- **返回**: 关系数组

### `get_person_relationships(genealogy_id: string, person_id: string)`
获取特定人员的所有关系
- **参数**: 族谱ID, 人员ID
- **返回**: 关系数组

### `update_relationship(genealogy_id: string, id: string, request: UpdateRelationshipRequest)`
更新关系信息
- **参数**: 族谱ID, 关系ID, 更新请求
- **返回**: 更新后的关系信息

### `delete_relationship(genealogy_id: string, id: string)`
删除关系
- **参数**: 族谱ID, 关系ID

## 事件管理 (Event Management)

### `create_event(genealogy_id: string, input: CreateEventInput)`
创建新事件
- **参数**: 族谱ID, 事件创建输入
- **返回**: 事件信息对象

### `get_events(genealogy_id: string)`
获取所有事件
- **参数**: 族谱ID
- **返回**: 事件数组

### `get_event(genealogy_id: string, id: string)`
获取特定事件
- **参数**: 族谱ID, 事件ID
- **返回**: 事件信息对象

### `get_person_events(genealogy_id: string, person_id: string)`
获取特定人员的所有事件
- **参数**: 族谱ID, 人员ID
- **返回**: 事件数组

### `get_events_by_type(genealogy_id: string, event_type: string)`
根据类型获取事件
- **参数**: 族谱ID, 事件类型
- **返回**: 事件数组

### `update_event(genealogy_id: string, id: string, input: UpdateEventInput)`
更新事件信息
- **参数**: 族谱ID, 事件ID, 更新输入
- **返回**: 更新后的事件信息

### `delete_event(genealogy_id: string, id: string)`
删除事件
- **参数**: 族谱ID, 事件ID

## 家庭管理 (Family Management)

### `create_family(genealogy_id: string, input: CreateFamilyInput)`
创建新家庭
- **参数**: 族谱ID, 家庭创建输入
- **返回**: 家庭信息对象

### `get_families(genealogy_id: string)`
获取所有家庭
- **参数**: 族谱ID
- **返回**: 家庭数组

### `get_family(genealogy_id: string, id: string)`
获取特定家庭
- **参数**: 族谱ID, 家庭ID
- **返回**: 家庭信息对象

### `update_family(genealogy_id: string, id: string, input: UpdateFamilyInput)`
更新家庭信息
- **参数**: 族谱ID, 家庭ID, 更新输入
- **返回**: 更新后的家庭信息

### `delete_family(genealogy_id: string, id: string)`
删除家庭
- **参数**: 族谱ID, 家庭ID

### `add_family_member(genealogy_id: string, input: AddFamilyMemberInput)`
添加家庭成员
- **参数**: 族谱ID, 添加成员输入
- **返回**: 成员信息对象

### `remove_family_member(genealogy_id: string, family_id: string, person_id: string)`
移除家庭成员
- **参数**: 族谱ID, 家庭ID, 人员ID

### `get_family_members(genealogy_id: string, family_id: string)`
获取家庭成员列表
- **参数**: 族谱ID, 家庭ID
- **返回**: 成员数组

### `get_person_families(genealogy_id: string, person_id: string)`
获取人员所属的家庭
- **参数**: 族谱ID, 人员ID
- **返回**: 家庭数组

## 媒体管理 (Media Management)

### `create_media(genealogy_id: string, input: CreateMediaInput)`
创建媒体记录
- **参数**: 族谱ID, 媒体创建输入
- **返回**: 媒体信息对象

### `get_media(genealogy_id: string, limit?: number, offset?: number)`
获取媒体列表
- **参数**: 族谱ID, 可选限制数量, 可选偏移量
- **返回**: 媒体数组

### `get_media_by_id(genealogy_id: string, id: string)`
获取特定媒体
- **参数**: 族谱ID, 媒体ID
- **返回**: 媒体信息对象

### `get_person_media(genealogy_id: string, person_id: string)`
获取人员相关媒体
- **参数**: 族谱ID, 人员ID
- **返回**: 媒体数组

### `get_media_by_type(genealogy_id: string, media_type: string)`
根据类型获取媒体
- **参数**: 族谱ID, 媒体类型
- **返回**: 媒体数组

### `update_media(genealogy_id: string, id: string, input: UpdateMediaInput)`
更新媒体信息
- **参数**: 族谱ID, 媒体ID, 更新输入
- **返回**: 更新后的媒体信息

### `delete_media(genealogy_id: string, id: string)`
删除媒体
- **参数**: 族谱ID, 媒体ID

## 搜索功能 (Search)

### `global_search(genealogy_id: string, query: string, search_type?: string, limit?: number)`
全局搜索
- **参数**: 族谱ID, 搜索查询, 可选搜索类型, 可选限制数量
- **返回**: 搜索结果对象

### `search_persons(genealogy_id: string, query: string, limit?: number)`
搜索人员
- **参数**: 族谱ID, 搜索查询, 可选限制数量
- **返回**: 人员数组

### `search_families(genealogy_id: string, query: string, limit?: number)`
搜索家庭
- **参数**: 族谱ID, 搜索查询, 可选限制数量
- **返回**: 家庭数组

### `search_events(genealogy_id: string, query: string, limit?: number)`
搜索事件
- **参数**: 族谱ID, 搜索查询, 可选限制数量
- **返回**: 事件数组

### `get_search_suggestions(genealogy_id: string, query: string, limit?: number)`
获取搜索建议
- **参数**: 族谱ID, 搜索查询, 可选限制数量
- **返回**: 建议列表对象

### `search_by_location(genealogy_id: string, location: string)`
根据地点搜索
- **参数**: 族谱ID, 地点
- **返回**: 搜索结果对象

### `search_by_date_range(genealogy_id: string, start_date: string, end_date: string)`
根据日期范围搜索
- **参数**: 族谱ID, 开始日期(RFC3339格式), 结束日期(RFC3339格式)
- **返回**: 搜索结果对象

### `advanced_person_search(genealogy_id: string, options: object)`
高级人员搜索
- **参数**: 族谱ID, 搜索选项对象
- **返回**: 人员数组

## 家族树 (Family Tree)

### `build_family_tree(genealogy_id: string, root_person_id: string, generations: number, direction: string)`
构建家族树
- **参数**: 族谱ID, 根人员ID, 代数, 方向("ancestors"|"descendants"|"both")
- **返回**: 家族树对象

### `find_shortest_path(genealogy_id: string, person1_id: string, person2_id: string)`
查找两人之间的最短关系路径
- **参数**: 族谱ID, 人员1 ID, 人员2 ID
- **返回**: 人员路径数组

### `find_common_ancestors(genealogy_id: string, person1_id: string, person2_id: string, max_generations: number)`
查找共同祖先
- **参数**: 族谱ID, 人员1 ID, 人员2 ID, 最大代数
- **返回**: 祖先数组

## 统计信息 (Statistics)

### `get_overview_stats(genealogy_id: string)`
获取概览统计
- **参数**: 族谱ID
- **返回**: 概览统计对象

### `get_family_stats(genealogy_id: string, family_id: string)`
获取家庭统计
- **参数**: 族谱ID, 家庭ID
- **返回**: 家庭统计对象

### `get_media_stats(genealogy_id: string)`
获取媒体统计
- **参数**: 族谱ID
- **返回**: 媒体统计对象

### `get_event_type_stats(genealogy_id: string)`
获取事件类型统计
- **参数**: 族谱ID
- **返回**: 事件类型统计数组

### `get_birth_trends(genealogy_id: string)`
获取出生趋势
- **参数**: 族谱ID
- **返回**: 趋势数组

### `get_age_distribution(genealogy_id: string)`
获取年龄分布
- **参数**: 族谱ID
- **返回**: 分布数组

### `get_location_stats(genealogy_id: string)`
获取地点统计
- **参数**: 族谱ID
- **返回**: 地点统计数组

### `get_growth_trends(genealogy_id: string)`
获取增长趋势
- **参数**: 族谱ID
- **返回**: 趋势数组

## 导出/导入 (Export/Import)

### `export_html(genealogy_id: string, output_path: string)`
导出为HTML格式
- **参数**: 族谱ID, 输出路径
- **返回**: 导出路径字符串
- **状态**: 🚧 待实现

### `export_pdf(genealogy_id: string, template: string, output_path: string)`
导出为PDF格式
- **参数**: 族谱ID, 模板名称, 输出路径
- **返回**: 导出路径字符串
- **状态**: 🚧 待实现

### `export_gedcom(genealogy_id: string, output_path: string)`
导出为GEDCOM格式
- **参数**: 族谱ID, 输出路径
- **返回**: 导出路径字符串
- **状态**: 🚧 待实现

### `import_gedcom(genealogy_id: string, file_path: string)`
从GEDCOM文件导入
- **参数**: 族谱ID, 文件路径
- **返回**: 导入结果对象
- **状态**: 🚧 待实现

## 使用示例 (JavaScript)

```javascript
import { invoke } from '@tauri-apps/api/core';

// 创建项目
const project = await invoke('create_project', {
  name: '张家族谱',
  description: '张氏家族的完整族谱记录'
});

// 创建族谱
const genealogy = await invoke('create_genealogy', {
  projectId: project.id,
  name: '主族谱',
  description: '张氏主支族谱'
});

// 创建人员
const person = await invoke('create_person', {
  genealogyId: genealogy.id,
  request: {
    firstName: '志明',
    lastName: '张',
    gender: 'Male',
    birthDate: '1980-01-01T00:00:00Z',
    birthPlace: '北京市'
  }
});

// 获取家族树
const familyTree = await invoke('build_family_tree', {
  genealogyId: genealogy.id,
  rootPersonId: person.id,
  generations: 5,
  direction: 'both'
});

// 搜索人员
const searchResults = await invoke('search_persons', {
  genealogyId: genealogy.id,
  query: '张',
  limit: 20
});
```

## 注意事项

1. **错误处理**: 所有命令都可能返回`GenealogyError`，需要在前端进行适当的错误处理
2. **UUID格式**: 所有ID参数都必须是有效的UUID字符串格式
3. **日期格式**: 日期参数应使用RFC3339格式 (ISO 8601)
4. **文件路径**: 文件路径应使用绝对路径或相对于应用工作目录的路径
5. **权限**: 某些文件操作可能需要适当的文件系统权限

---

本API提供了完整的族谱应用功能，从基础的CRUD操作到复杂的家族树构建和统计分析。所有功能都通过Tauri的invoke机制从前端调用。