---
title: "API接口设计"
category: "模块"
tags: [api, rest, endpoints, genealogy, interface]
related: ["./database_models.md"]
updated: 2025-07-23
version: "v1.0.0"
status: "Draft"
maintainers: ["@ai_assistant"]
---

# API接口设计

## 概述

本文档定义了族谱应用的REST API接口规范，包括所有核心功能的HTTP端点设计。

## 基础信息

- **基础URL**: `http://localhost:3001/api/v1`
- **内容类型**: `application/json`
- **认证方式**: Bearer Token (JWT)
- **响应格式**: JSON

## 通用响应格式

### 成功响应
```typescript
interface SuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}
```

### 错误响应
```typescript
interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
}
```

### 分页响应
```typescript
interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
```

## 认证与授权

### POST /auth/register
用户注册

**请求体:**
```typescript
{
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}
```

**响应:**
```typescript
{
  success: true;
  data: {
    user: User;
    token: string;
  };
}
```

### POST /auth/login
用户登录

**请求体:**
```typescript
{
  email: string;
  password: string;
}
```

**响应:**
```typescript
{
  success: true;
  data: {
    user: User;
    token: string;
  };
}
```

### POST /auth/logout
用户登出

**响应:**
```typescript
{
  success: true;
  message: "Successfully logged out";
}
```

### GET /auth/me
获取当前用户信息

**响应:**
```typescript
{
  success: true;
  data: User;
}
```

## 人员管理 (Persons)

### GET /persons
获取人员列表

**查询参数:**
- `page?: number` - 页码 (默认: 1)
- `limit?: number` - 每页数量 (默认: 20)
- `search?: string` - 搜索关键词
- `familyId?: string` - 家庭ID筛选
- `isLiving?: boolean` - 是否在世筛选
- `gender?: 'male' | 'female' | 'unknown'` - 性别筛选

**响应:** `PaginatedResponse<Person>`

### GET /persons/:id
获取特定人员详细信息

**响应:**
```typescript
{
  success: true;
  data: Person & {
    relationships: Relationship[];
    events: Event[];
    media: Media[];
    families: Family[];
  };
}
```

### POST /persons
创建新人员

**请求体:** `Omit<Person, 'id' | 'createdAt' | 'updatedAt'>`

**响应:**
```typescript
{
  success: true;
  data: Person;
}
```

### PUT /persons/:id
更新人员信息

**请求体:** `Partial<Omit<Person, 'id' | 'createdAt' | 'updatedAt'>>`

**响应:**
```typescript
{
  success: true;
  data: Person;
}
```

### DELETE /persons/:id
删除人员

**响应:**
```typescript
{
  success: true;
  message: "Person deleted successfully";
}
```

### GET /persons/:id/family-tree
获取人员的家族树

**查询参数:**
- `generations?: number` - 显示的代数 (默认: 3)
- `direction?: 'ancestors' | 'descendants' | 'both'` - 树的方向 (默认: 'both')

**响应:**
```typescript
{
  success: true;
  data: {
    rootPerson: Person;
    tree: FamilyTreeNode[];
  };
}

interface FamilyTreeNode {
  person: Person;
  relationships: {
    spouses: Person[];
    children: Person[];
    parents: Person[];
  };
  generation: number;
}
```

## 关系管理 (Relationships)

### GET /relationships
获取关系列表

**查询参数:**
- `personId?: string` - 特定人员的关系
- `relationshipType?: RelationshipType` - 关系类型筛选

**响应:** `PaginatedResponse<Relationship>`

### POST /relationships
创建新关系

**请求体:**
```typescript
{
  person1Id: string;
  person2Id: string;
  relationshipType: RelationshipType;
  startDate?: Date;
  endDate?: Date;
  notes?: string;
}
```

**响应:**
```typescript
{
  success: true;
  data: Relationship;
}
```

### PUT /relationships/:id
更新关系信息

**请求体:** `Partial<Omit<Relationship, 'id' | 'createdAt' | 'updatedAt'>>`

**响应:**
```typescript
{
  success: true;
  data: Relationship;
}
```

### DELETE /relationships/:id
删除关系

**响应:**
```typescript
{
  success: true;
  message: "Relationship deleted successfully";
}
```

## 家庭管理 (Families)

### GET /families
获取家庭列表

**查询参数:**
- `page?: number` - 页码
- `limit?: number` - 每页数量
- `search?: string` - 搜索家族名

**响应:** `PaginatedResponse<Family>`

### GET /families/:id
获取家庭详细信息

**响应:**
```typescript
{
  success: true;
  data: Family & {
    members: (FamilyMember & { person: Person })[];
    totalMembers: number;
  };
}
```

### POST /families
创建新家庭

**请求体:** `Omit<Family, 'id' | 'createdAt' | 'updatedAt'>`

**响应:**
```typescript
{
  success: true;
  data: Family;
}
```

### PUT /families/:id
更新家庭信息

**请求体:** `Partial<Omit<Family, 'id' | 'createdAt' | 'updatedAt'>>`

**响应:**
```typescript
{
  success: true;
  data: Family;
}
```

### DELETE /families/:id
删除家庭

**响应:**
```typescript
{
  success: true;
  message: "Family deleted successfully";
}
```

### POST /families/:id/members
添加家庭成员

**请求体:**
```typescript
{
  personId: string;
  role: 'head' | 'member' | 'guest';
  joinedDate?: Date;
  notes?: string;
}
```

**响应:**
```typescript
{
  success: true;
  data: FamilyMember;
}
```

### DELETE /families/:familyId/members/:personId
移除家庭成员

**响应:**
```typescript
{
  success: true;
  message: "Family member removed successfully";
}
```

## 事件管理 (Events)

### GET /events
获取事件列表

**查询参数:**
- `personId?: string` - 特定人员的事件
- `eventType?: EventType` - 事件类型筛选
- `startDate?: Date` - 开始日期筛选
- `endDate?: Date` - 结束日期筛选

**响应:** `PaginatedResponse<Event>`

### GET /events/:id
获取事件详细信息

**响应:**
```typescript
{
  success: true;
  data: Event & {
    person: Person;
    media: Media[];
  };
}
```

### POST /events
创建新事件

**请求体:** `Omit<Event, 'id' | 'createdAt' | 'updatedAt'>`

**响应:**
```typescript
{
  success: true;
  data: Event;
}
```

### PUT /events/:id
更新事件信息

**请求体:** `Partial<Omit<Event, 'id' | 'createdAt' | 'updatedAt'>>`

**响应:**
```typescript
{
  success: true;
  data: Event;
}
```

### DELETE /events/:id
删除事件

**响应:**
```typescript
{
  success: true;
  message: "Event deleted successfully";
}
```

## 媒体管理 (Media)

### GET /media
获取媒体文件列表

**查询参数:**
- `personId?: string` - 特定人员的媒体
- `eventId?: string` - 特定事件的媒体
- `familyId?: string` - 特定家庭的媒体
- `mediaType?: 'photo' | 'document' | 'video' | 'audio'` - 媒体类型筛选

**响应:** `PaginatedResponse<Media>`

### GET /media/:id
获取媒体文件详细信息

**响应:**
```typescript
{
  success: true;
  data: Media;
}
```

### POST /media
上传媒体文件

**请求:** Multipart form data
- `file: File` - 文件
- `personId?: string` - 关联人员ID
- `eventId?: string` - 关联事件ID
- `familyId?: string` - 关联家庭ID
- `title?: string` - 标题
- `description?: string` - 描述
- `captureDate?: Date` - 拍摄日期
- `privacy: 'public' | 'family' | 'private'` - 隐私级别

**响应:**
```typescript
{
  success: true;
  data: Media;
}
```

### PUT /media/:id
更新媒体文件信息

**请求体:** `Partial<Omit<Media, 'id' | 'fileName' | 'filePath' | 'fileSize' | 'mimeType' | 'uploadedBy' | 'createdAt' | 'updatedAt'>>`

**响应:**
```typescript
{
  success: true;
  data: Media;
}
```

### DELETE /media/:id
删除媒体文件

**响应:**
```typescript
{
  success: true;
  message: "Media file deleted successfully";
}
```

### GET /media/:id/download
下载媒体文件

**响应:** 文件流

## 搜索功能

### GET /search
全局搜索

**查询参数:**
- `q: string` - 搜索关键词
- `type?: 'person' | 'family' | 'event'` - 搜索类型
- `limit?: number` - 结果数量限制

**响应:**
```typescript
{
  success: true;
  data: {
    persons: Person[];
    families: Family[];
    events: Event[];
    total: number;
  };
}
```

### GET /search/suggestions
搜索建议

**查询参数:**
- `q: string` - 搜索关键词
- `limit?: number` - 结果数量限制

**响应:**
```typescript
{
  success: true;
  data: {
    suggestions: string[];
  };
}
```

## 统计信息

### GET /stats/overview
获取总体统计信息

**响应:**
```typescript
{
  success: true;
  data: {
    totalPersons: number;
    totalFamilies: number;
    totalEvents: number;
    totalMedia: number;
    livingPersons: number;
    deceasedPersons: number;
    recentEvents: Event[];
  };
}
```

### GET /stats/family/:id
获取家庭统计信息

**响应:**
```typescript
{
  success: true;
  data: {
    totalMembers: number;
    generations: number;
    oldestMember: Person;
    youngestMember: Person;
    membersByGeneration: { generation: number; count: number }[];
  };
}
```

## 数据导出/导入

### GET /export/gedcom/:familyId
导出GEDCOM格式文件

**响应:** GEDCOM文件流

### POST /import/gedcom
导入GEDCOM格式文件

**请求:** Multipart form data
- `file: File` - GEDCOM文件
- `familyId?: string` - 目标家庭ID

**响应:**
```typescript
{
  success: true;
  data: {
    importedPersons: number;
    importedRelationships: number;
    importedEvents: number;
    warnings: string[];
  };
}
```

## 错误代码

| 错误代码 | HTTP状态码 | 描述 |
|---------|-----------|------|
| `AUTH_001` | 401 | 未授权访问 |
| `AUTH_002` | 403 | 权限不足 |
| `USER_001` | 404 | 用户不存在 |
| `USER_002` | 409 | 用户名或邮箱已存在 |
| `PERSON_001` | 404 | 人员不存在 |
| `PERSON_002` | 400 | 人员数据无效 |
| `FAMILY_001` | 404 | 家庭不存在 |
| `RELATION_001` | 404 | 关系不存在 |
| `RELATION_002` | 409 | 关系已存在 |
| `EVENT_001` | 404 | 事件不存在 |
| `MEDIA_001` | 404 | 媒体文件不存在 |
| `MEDIA_002` | 413 | 文件大小超出限制 |
| `MEDIA_003` | 415 | 不支持的文件类型 |
| `VALID_001` | 400 | 请求参数验证失败 |
| `SERVER_001` | 500 | 服务器内部错误 |

## 速率限制

- 认证端点: 每分钟5次请求
- 文件上传: 每分钟10次请求
- 其他端点: 每分钟100次请求

## 请求示例

### 创建人员
```bash
curl -X POST http://localhost:3001/api/v1/persons \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "firstName": "张",
    "lastName": "三",
    "gender": "male",
    "birthDate": "1990-01-01",
    "birthPlace": "北京",
    "isLiving": true,
    "privacy": "family"
  }'
```

### 获取家族树
```bash
curl -X GET "http://localhost:3001/api/v1/persons/123/family-tree?generations=4&direction=both" \
  -H "Authorization: Bearer <token>"
```

### 搜索人员
```bash
curl -X GET "http://localhost:3001/api/v1/search?q=张三&type=person&limit=10" \
  -H "Authorization: Bearer <token>"
```