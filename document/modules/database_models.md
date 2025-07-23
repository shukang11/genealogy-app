---
title: "数据库模型设计"
category: "模块"
tags: [database, models, genealogy, schema]
related: ["./api_interfaces.md"]
updated: 2025-07-23
version: "v1.0.0"
status: "Draft"
maintainers: ["@ai_assistant"]
---

# 数据库模型设计

## 概述

本文档定义了族谱应用的核心数据库模型，包括人员、关系、家庭、事件等实体的数据结构设计。

## 核心模型

### 1. Person (人员)

存储个人基本信息的核心实体。

```typescript
interface Person {
  id: string;                    // 唯一标识符
  firstName: string;             // 名
  lastName: string;              // 姓
  middleName?: string;           // 中间名（可选）
  gender: 'male' | 'female' | 'unknown'; // 性别
  birthDate?: Date;              // 出生日期
  deathDate?: Date;              // 去世日期
  birthPlace?: string;           // 出生地
  deathPlace?: string;           // 去世地
  occupation?: string;           // 职业
  biography?: string;            // 个人简介
  avatar?: string;               // 头像路径
  isLiving: boolean;             // 是否在世
  privacy: 'public' | 'family' | 'private'; // 隐私级别
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}
```

### 2. Relationship (关系)

定义人员之间的家庭关系。

```typescript
interface Relationship {
  id: string;                    // 唯一标识符
  person1Id: string;             // 人员1的ID
  person2Id: string;             // 人员2的ID
  relationshipType: RelationshipType; // 关系类型
  startDate?: Date;              // 关系开始日期（如结婚日期）
  endDate?: Date;                // 关系结束日期（如离婚日期）
  notes?: string;                // 备注
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}

enum RelationshipType {
  PARENT = 'parent',             // 父母关系
  CHILD = 'child',               // 子女关系
  SPOUSE = 'spouse',             // 配偶关系
  SIBLING = 'sibling',           // 兄弟姐妹关系
  GRANDPARENT = 'grandparent',   // 祖父母关系
  GRANDCHILD = 'grandchild',     // 孙子女关系
  UNCLE_AUNT = 'uncle_aunt',     // 叔伯姑姨关系
  NEPHEW_NIECE = 'nephew_niece', // 侄子女关系
  COUSIN = 'cousin'              // 堂兄弟姐妹关系
}
```

### 3. Family (家庭)

家庭单位，用于组织相关人员。

```typescript
interface Family {
  id: string;                    // 唯一标识符
  familyName: string;            // 家族姓氏
  description?: string;          // 家族描述
  foundedDate?: Date;            // 建立日期
  origin?: string;               // 家族起源地
  motto?: string;                // 家族格言
  coat_of_arms?: string;         // 家族徽章图片路径
  privacy: 'public' | 'family' | 'private'; // 隐私级别
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}
```

### 4. FamilyMember (家庭成员)

人员与家庭的关联关系。

```typescript
interface FamilyMember {
  id: string;                    // 唯一标识符
  familyId: string;              // 家庭ID
  personId: string;              // 人员ID
  role: 'head' | 'member' | 'guest'; // 在家庭中的角色
  joinedDate?: Date;             // 加入日期
  notes?: string;                // 备注
  createdAt: Date;               // 创建时间
}
```

### 5. Event (事件)

记录人员生命中的重要事件。

```typescript
interface Event {
  id: string;                    // 唯一标识符
  personId: string;              // 关联人员ID
  eventType: EventType;          // 事件类型
  title: string;                 // 事件标题
  description?: string;          // 事件描述
  eventDate?: Date;              // 事件日期
  location?: string;             // 事件地点
  source?: string;               // 信息来源
  certainty: 'certain' | 'probable' | 'possible'; // 确定性级别
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}

enum EventType {
  BIRTH = 'birth',               // 出生
  DEATH = 'death',               // 去世
  MARRIAGE = 'marriage',         // 结婚
  DIVORCE = 'divorce',           // 离婚
  BAPTISM = 'baptism',           // 洗礼
  GRADUATION = 'graduation',     // 毕业
  EMPLOYMENT = 'employment',     // 就业
  MIGRATION = 'migration',       // 迁移
  MILITARY = 'military',         // 军事服役
  OTHER = 'other'                // 其他
}
```

### 6. Media (媒体文件)

存储与人员或事件相关的媒体文件。

```typescript
interface Media {
  id: string;                    // 唯一标识符
  personId?: string;             // 关联人员ID（可选）
  eventId?: string;              // 关联事件ID（可选）
  familyId?: string;             // 关联家庭ID（可选）
  fileName: string;              // 文件名
  filePath: string;              // 文件路径
  fileSize: number;              // 文件大小（字节）
  mimeType: string;              // MIME类型
  mediaType: 'photo' | 'document' | 'video' | 'audio'; // 媒体类型
  title?: string;                // 标题
  description?: string;          // 描述
  captureDate?: Date;            // 拍摄/创建日期
  uploadedBy: string;            // 上传者ID
  privacy: 'public' | 'family' | 'private'; // 隐私级别
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}
```

### 7. User (用户)

系统用户管理。

```typescript
interface User {
  id: string;                    // 唯一标识符
  username: string;              // 用户名
  email: string;                 // 邮箱
  passwordHash: string;          // 密码哈希
  firstName: string;             // 名
  lastName: string;              // 姓
  personId?: string;             // 关联的Person记录ID
  role: 'admin' | 'editor' | 'viewer'; // 用户角色
  isActive: boolean;             // 是否激活
  lastLoginAt?: Date;            // 最后登录时间
  createdAt: Date;               // 创建时间
  updatedAt: Date;               // 更新时间
}
```

## 数据关系图

```mermaid
erDiagram
  Person ||--o{ Relationship : has
  Person ||--o{ Event : experiences
  Person ||--o{ Media : owns
  Person ||--o{ FamilyMember : belongs_to
  Family ||--o{ FamilyMember : contains
  Event ||--o{ Media : documents
  User ||--o| Person : represents
  
  Person {
    string id PK
    string firstName
    string lastName
    string gender
    date birthDate
    date deathDate
    boolean isLiving
  }
  
  Relationship {
    string id PK
    string person1Id FK
    string person2Id FK
    string relationshipType
    date startDate
    date endDate
  }
  
  Family {
    string id PK
    string familyName
    string description
    date foundedDate
  }
  
  Event {
    string id PK
    string personId FK
    string eventType
    string title
    date eventDate
    string location
  }
  
  Media {
    string id PK
    string personId FK
    string eventId FK
    string fileName
    string filePath
    string mediaType
  }
```

## 索引建议

为了优化查询性能，建议创建以下索引：

```sql
-- Person表索引
CREATE INDEX idx_person_name ON Person(lastName, firstName);
CREATE INDEX idx_person_birth_date ON Person(birthDate);
CREATE INDEX idx_person_living ON Person(isLiving);

-- Relationship表索引
CREATE INDEX idx_relationship_person1 ON Relationship(person1Id);
CREATE INDEX idx_relationship_person2 ON Relationship(person2Id);
CREATE INDEX idx_relationship_type ON Relationship(relationshipType);

-- Event表索引
CREATE INDEX idx_event_person ON Event(personId);
CREATE INDEX idx_event_type ON Event(eventType);
CREATE INDEX idx_event_date ON Event(eventDate);

-- Media表索引
CREATE INDEX idx_media_person ON Media(personId);
CREATE INDEX idx_media_event ON Media(eventId);
CREATE INDEX idx_media_type ON Media(mediaType);

-- FamilyMember表索引
CREATE INDEX idx_family_member_family ON FamilyMember(familyId);
CREATE INDEX idx_family_member_person ON FamilyMember(personId);
```

## 数据约束

- 人员的出生日期不能晚于去世日期
- 关系必须是双向的（如果A是B的父亲，那么B是A的孩子）
- 同一对人员之间不能有重复的关系类型
- 媒体文件必须关联到至少一个实体（人员、事件或家庭）
- 用户邮箱必须唯一