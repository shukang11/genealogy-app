# Genealogy App Data Structure Design

## Project Overview

This document records the complete process from analyzing the original data structure to the final database design for the genealogy application, providing a universal and extensible genealogy data model.

## Original Structure Analysis

### Existing Problems
1. **Type Inconsistency**: `Person.identifier` is `string`, `Relationship.fromId/toId` is `number` 
2. **Complex ID Management**: Lack of unified ID generation strategy
3. **Low Query Efficiency**: Each query requires traversing the entire relationship collection
4. **Limited Relationship Types**: Cannot support complex family relationships
5. **Missing Time Dimension**: Cannot handle historical changes in relationships

## Core Requirements for Genealogy Software

### Basic Query Requirements
- Descendant/ancestor search (within N generations)
- Common ancestor search
- Sibling relationship queries
- Family statistical analysis

### Complex Relationship Handling
- Multiple marriages, adoption relationships
- Step-children, cohabitation relationships
- Time-based changes from divorce and remarriage
- Distinction between blood and legal relationships

### Data Management Requirements
- Handling missing information
- Data source tracking
- Reliability assessment
- Privacy protection control

## New Data Structure Design

### Core Type Definitions

```typescript
// Extended relationship types
export enum RelationType {
  // Blood relationships
  BIOLOGICAL_PARENT = 'biological_parent',
  BIOLOGICAL_CHILD = 'biological_child',
  
  // Legal relationships
  ADOPTIVE_PARENT = 'adoptive_parent',
  ADOPTIVE_CHILD = 'adoptive_child',
  STEP_PARENT = 'step_parent',
  STEP_CHILD = 'step_child',
  
  // Marriage relationships
  SPOUSE = 'spouse',
  PARTNER = 'partner',
  FORMER_SPOUSE = 'former_spouse',
  
  // Siblings
  FULL_SIBLING = 'full_sibling',
  HALF_SIBLING = 'half_sibling',
  STEP_SIBLING = 'step_sibling',
  
  // Others
  GUARDIAN = 'guardian',
  WARD = 'ward',
  GODPARENT = 'godparent',
  GODCHILD = 'godchild'
}

// Flexible date type
interface FlexibleDate {
  year?: number;
  month?: number;
  day?: number;
  circa?: boolean;      // approximately
  before?: boolean;     // before
  after?: boolean;      // after
  text?: string;        // text description
}

// Location information
interface Place {
  name: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  province?: string;
  city?: string;
}

// Privacy levels
export enum PrivacyLevel {
  PUBLIC = 0,           // public
  FAMILY_ONLY = 1,      // family members only
  CLOSE_FAMILY = 2,     // immediate family only
  PRIVATE = 3           // private
}
```

### Core Entity Models

```typescript
// Person information
export interface Person {
  id: string;                    // UUID
  names: PersonName[];           // multiple names
  gender?: 'male' | 'female' | 'unknown';
  lifeEvents: LifeEvent[];       // life events
  attributes: Map<string, any>;  // custom attributes
  privacy: PrivacyLevel;
  
  // Media files
  photos?: string[];
  documents?: string[];
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  sources?: string[];
  notes?: string;
}

// Relationship model
export interface Relationship {
  id: string;
  fromPersonId: string;
  toPersonId: string;
  type: RelationType;
  
  // Time range
  startDate?: FlexibleDate;
  endDate?: FlexibleDate;
  
  // Relationship attributes
  attributes: Map<string, any>;
  confidence: number;            // confidence 0-1
  sources?: string[];
  
  // Metadata
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  notes?: string;
}

// Life events
interface LifeEvent {
  id: string;
  type: 'birth' | 'death' | 'marriage' | 'divorce' | 'education' | 'career' | 'migration' | 'custom';
  date?: FlexibleDate;
  place?: Place;
  description?: string;
  sources?: string[];
  confidence: number;
}

// Person names
interface PersonName {
  type: 'birth' | 'married' | 'nickname' | 'professional' | 'other';
  firstName: string;
  lastName: string;
  middleName?: string;
  title?: string;
  isPrimary: boolean;
}
```

## Database Table Design

### Core Table Structure

#### 1. Person Basic Information Table
```sql
CREATE TABLE persons (
    id VARCHAR(36) PRIMARY KEY,
    gender ENUM('male', 'female', 'unknown') DEFAULT 'unknown',
    privacy_level TINYINT DEFAULT 0,
    is_living BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(36),
    notes TEXT,
    INDEX idx_gender (gender),
    INDEX idx_privacy (privacy_level),
    INDEX idx_living (is_living)
);
```

#### 2. Person Names Table
```sql
CREATE TABLE person_names (
    id VARCHAR(36) PRIMARY KEY,
    person_id VARCHAR(36) NOT NULL,
    name_type ENUM('birth', 'married', 'nickname', 'professional', 'other') DEFAULT 'birth',
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    title VARCHAR(50),
    is_primary BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    INDEX idx_person_id (person_id),
    INDEX idx_full_name (first_name, last_name),
    FULLTEXT INDEX idx_names_fulltext (first_name, last_name, middle_name)
);
```

#### 3. Relationships Table
```sql
CREATE TABLE relationships (
    id VARCHAR(36) PRIMARY KEY,
    from_person_id VARCHAR(36) NOT NULL,
    to_person_id VARCHAR(36) NOT NULL,
    relationship_type VARCHAR(50) NOT NULL,
    start_date_year INT,
    start_date_month TINYINT,
    start_date_day TINYINT,
    start_date_circa BOOLEAN DEFAULT FALSE,
    end_date_year INT,
    end_date_month TINYINT,
    end_date_day TINYINT,
    end_date_circa BOOLEAN DEFAULT FALSE,
    confidence DECIMAL(3,2) DEFAULT 1.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(36),
    notes TEXT,
    FOREIGN KEY (from_person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (to_person_id) REFERENCES persons(id) ON DELETE CASCADE,
    INDEX idx_from_person (from_person_id),
    INDEX idx_to_person (to_person_id),
    INDEX idx_relationship_type (relationship_type),
    INDEX idx_relationships_composite (from_person_id, relationship_type, start_date_year),
    UNIQUE KEY unique_relationship (from_person_id, to_person_id, relationship_type, start_date_year)
);
```

#### 4. Life Events Table
```sql
CREATE TABLE life_events (
    id VARCHAR(36) PRIMARY KEY,
    person_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    event_date_year INT,
    event_date_month TINYINT,
    event_date_day TINYINT,
    event_date_circa BOOLEAN DEFAULT FALSE,
    event_date_before BOOLEAN DEFAULT FALSE,
    event_date_after BOOLEAN DEFAULT FALSE,
    event_date_text VARCHAR(100),
    place_name VARCHAR(200),
    place_latitude DECIMAL(10, 8),
    place_longitude DECIMAL(11, 8),
    place_country VARCHAR(100),
    place_province VARCHAR(100),
    place_city VARCHAR(100),
    description TEXT,
    confidence DECIMAL(3,2) DEFAULT 1.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    INDEX idx_person_id (person_id),
    INDEX idx_event_type (event_type),
    INDEX idx_events_date_range (event_date_year, event_date_month, event_type),
    SPATIAL INDEX idx_events_location (POINT(place_longitude, place_latitude))
);
```

### Extended Table Structure

#### 5. Custom Attributes Table (EAV Pattern)
```sql
CREATE TABLE person_attributes (
    id VARCHAR(36) PRIMARY KEY,
    person_id VARCHAR(36) NOT NULL,
    attribute_name VARCHAR(100) NOT NULL,
    attribute_value TEXT,
    attribute_type ENUM('string', 'number', 'date', 'boolean', 'json') DEFAULT 'string',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    INDEX idx_person_id (person_id),
    INDEX idx_attribute_name (attribute_name),
    UNIQUE KEY unique_person_attribute (person_id, attribute_name)
);

CREATE TABLE relationship_attributes (
    id VARCHAR(36) PRIMARY KEY,
    relationship_id VARCHAR(36) NOT NULL,
    attribute_name VARCHAR(100) NOT NULL,
    attribute_value TEXT,
    attribute_type ENUM('string', 'number', 'date', 'boolean', 'json') DEFAULT 'string',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE,
    INDEX idx_relationship_id (relationship_id),
    INDEX idx_attribute_name (attribute_name)
);
```

#### 6. Data Source Management
```sql
CREATE TABLE sources (
    id VARCHAR(36) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    author VARCHAR(100),
    publication_date DATE,
    url VARCHAR(500),
    description TEXT,
    source_type ENUM('book', 'document', 'website', 'interview', 'photo', 'other') DEFAULT 'other',
    reliability DECIMAL(3,2) DEFAULT 0.50,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_source_type (source_type),
    INDEX idx_reliability (reliability)
);

CREATE TABLE person_sources (
    person_id VARCHAR(36) NOT NULL,
    source_id VARCHAR(36) NOT NULL,
    page_number VARCHAR(20),
    notes TEXT,
    PRIMARY KEY (person_id, source_id),
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
);

CREATE TABLE relationship_sources (
    relationship_id VARCHAR(36) NOT NULL,
    source_id VARCHAR(36) NOT NULL,
    page_number VARCHAR(20),
    notes TEXT,
    PRIMARY KEY (relationship_id, source_id),
    FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
);
```

#### 7. Media File Management
```sql
CREATE TABLE media_files (
    id VARCHAR(36) PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255),
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    file_type ENUM('photo', 'document', 'video', 'audio', 'other') DEFAULT 'other',
    title VARCHAR(200),
    description TEXT,
    upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    uploaded_by VARCHAR(36),
    INDEX idx_file_type (file_type),
    INDEX idx_upload_date (upload_date)
);

CREATE TABLE person_media (
    person_id VARCHAR(36) NOT NULL,
    media_id VARCHAR(36) NOT NULL,
    is_profile_photo BOOLEAN DEFAULT FALSE,
    display_order INT DEFAULT 0,
    PRIMARY KEY (person_id, media_id),
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (media_id) REFERENCES media_files(id) ON DELETE CASCADE,
    INDEX idx_profile_photo (is_profile_photo),
    INDEX idx_display_order (display_order)
);
```

#### 8. Family Tree and Permission Management
```sql
CREATE TABLE family_trees (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    owner_id VARCHAR(36) NOT NULL,
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_owner_id (owner_id),
    INDEX idx_is_public (is_public),
    INDEX idx_name (name)
);

CREATE TABLE tree_root_persons (
    tree_id VARCHAR(36) NOT NULL,
    person_id VARCHAR(36) NOT NULL,
    display_order INT DEFAULT 0,
    PRIMARY KEY (tree_id, person_id),
    FOREIGN KEY (tree_id) REFERENCES family_trees(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    INDEX idx_display_order (display_order)
);

CREATE TABLE tree_collaborators (
    tree_id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    permission_level ENUM('read', 'write', 'admin') DEFAULT 'read',
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by VARCHAR(36),
    PRIMARY KEY (tree_id, user_id),
    FOREIGN KEY (tree_id) REFERENCES family_trees(id) ON DELETE CASCADE,
    INDEX idx_permission_level (permission_level)
);
```

## High-Performance Query Optimization

### Common Query Patterns

```sql
-- Find all children of a person
SELECT p.* FROM persons p
JOIN relationships r ON p.id = r.from_person_id
WHERE r.to_person_id = ? 
    AND r.relationship_type IN ('biological_child', 'adoptive_child')
    AND (r.end_date_year IS NULL OR r.end_date_year > YEAR(CURDATE()));

-- Recursive ancestor query
WITH RECURSIVE ancestors AS (
    SELECT person_id, 0 as depth FROM (SELECT ? as person_id) base
    UNION ALL
    SELECT r.to_person_id, depth + 1
    FROM ancestors a
    JOIN relationships r ON a.person_id = r.from_person_id
    WHERE r.relationship_type LIKE '%_parent' AND depth < 10
)
SELECT * FROM ancestors;

-- Family geographic distribution statistics
SELECT 
    place_country,
    place_province,
    COUNT(*) as person_count
FROM life_events 
WHERE event_type = 'birth'
GROUP BY place_country, place_province
ORDER BY person_count DESC;
```

## Implementation Recommendations

### Data Migration Strategy
1. **Progressive Migration**: Gradually migrate from existing simple structure to new structure
2. **Data Validation**: Ensure relationship integrity and consistency
3. **Backup Plan**: Complete data backup and rollback mechanism

### Performance Optimization
1. **Index Strategy**: Build composite indexes based on query patterns
2. **Caching Mechanism**: Cache high-frequency query results
3. **Partitioning Strategy**: Partition large tables by time or region

### Scalability Considerations
1. **Microservice Architecture**: Separate person service, relationship service, media service
2. **API Design**: RESTful API supporting multi-platform access
3. **Internationalization**: Multi-language and localization support

## Summary

This design provides:
- **Complete Data Model**: Supports complex genealogy relationships and time dimensions
- **High-Performance Storage**: Optimized database table structure and index strategy
- **Good Scalability**: Flexible attribute system and permission control
- **Enterprise Features**: Data source tracking, version control, privacy protection

This solution can meet all core requirements of modern genealogy applications and provides a solid foundation for future expansion.

---

## Genealogy CLI Tool

### 概述

`genealogy-cli` 是一个用于处理族谱数据的命令行工具，支持从结构化 SQL 文件初始化数据库、导入族谱数据、验证数据完整性和导出各种格式的功能。

### 安装与编译

```bash
# 克隆项目
git clone <repository-url>
cd genealogy-app

# 编译 CLI 工具
cargo build --release -p genealogy-cli

# 或者直接运行开发版本
cargo run -p genealogy-cli -- <命令>
```

### 命令参考

#### 基本语法

```bash
genealogy [选项] <命令>
```

#### 全局选项

- `-v, --verbose` - 启用详细日志输出
- `-w, --workspace <路径>` - 指定工作目录路径（默认: workspace）
- `-h, --help` - 显示帮助信息
- `-V, --version` - 显示版本信息

#### 可用命令

##### 1. 初始化数据库

```bash
genealogy init
```

**功能**: 基于 `V1__initial.sql` 脚本创建 SQLite 数据库

**示例**:
```bash
# 在默认工作目录中初始化数据库
genealogy init

# 指定工作目录
genealogy -w ./my-genealogy init
```

**输出**:
- 创建 `workspace/genealogy.db` 数据库文件
- 初始化所有必需的表结构

##### 2. 导入数据

```bash
genealogy import [选项]
```

**选项**:
- `-p, --pattern <模式>` - 过滤 SQL 文件的模式匹配

**功能**: 从 `structured-sql/` 目录导入族谱数据到数据库

**示例**:
```bash
# 导入所有 SQL 文件
genealogy import

# 只导入特定世代
genealogy import -p "generation-01"
genealogy import -p "始祖"

# 导入多个世代
genealogy import -p "generation-0"  # 匹配 01, 02, 03 等
```

**处理流程**:
1. 扫描 `workspace/structured-sql/` 目录
2. 按文件名排序（确保世代顺序）
3. 依次执行每个 SQL 文件
4. 显示导入进度和结果

##### 3. 数据验证

```bash
genealogy validate [选项]
```

**选项**:
- `-s, --scope <范围>` - 验证范围（all, relationships, generations, names）

**功能**: 验证数据库中的数据完整性和一致性

**示例**:
```bash
# 全面验证
genealogy validate

# 只验证关系数据
genealogy validate -s relationships

# 只验证世代数据
genealogy validate -s generations
```

**验证项目**:
- 关系完整性检查
- 字辈一致性检查
- 出嗣承嗣逻辑检查
- 日期和排行合理性

##### 4. 数据导出

```bash
genealogy export [选项]
```

**选项**:
- `-f, --format <格式>` - 输出格式（yaml, json, sql）
- `-o, --output <文件>` - 输出文件路径

**功能**: 将数据库数据导出为各种格式

**示例**:
```bash
# 导出为 YAML（默认）
genealogy export

# 导出为 JSON
genealogy export -f json -o family-tree.json

# 导出为 SQL
genealogy export -f sql -o backup.sql
```

##### 5. 统计信息

```bash
genealogy stats
```

**功能**: 显示工作区和数据库的统计信息

**输出内容**:
- 工作目录路径
- 数据库状态（已创建/未创建）
- 文件统计（SQL、图片、文本文件数量）
- 配置文件状态

**示例输出**:
```
📊 工作区统计
  工作目录: workspace
  💾 数据库状态: 已创建
  📍 数据库位置: workspace/genealogy.db
  📁 文件统计:
    SQL文件: 11 个
    图片文件: 100 个
    文本文件: 17 个
  ⚙️  配置状态: 已就绪
```

##### 6. 列出文件

```bash
genealogy list [目录名]
```

**功能**: 列出指定目录或工作区的文件和子目录

**示例**:
```bash
# 列出工作区内容
genealogy list

# 列出特定目录
genealogy list structured-sql
genealogy list inputs
genealogy list text-conversion
```

### 工作区结构

CLI 工具期望的标准工作区结构：

```
workspace/
├── genealogy.db              # SQLite 数据库文件（init 命令创建）
├── structured-sql/           # 结构化 SQL 数据文件
│   ├── generation-01-始祖.sql
│   ├── generation-02-二世.sql
│   └── ...
├── inputs/                   # 原始图片文件
│   ├── 001.jpg
│   ├── 002.jpg
│   └── ...
├── text-conversion/          # 文本转换结果
│   ├── generation-01-始祖.txt
│   ├── generation-02-二世.txt
│   └── ...
└── genealogy-config/         # 配置文件
    ├── genealogy-master.yaml
    └── generation-*.yaml
```

### 典型工作流程

#### 1. 初始化新项目
```bash
# 创建工作目录
mkdir my-family-tree
cd my-family-tree

# 准备数据文件（将 SQL 文件放入 structured-sql/）
# 初始化数据库
genealogy init

# 查看状态
genealogy stats
```

#### 2. 导入族谱数据
```bash
# 逐步导入（推荐）
genealogy import -p "generation-01"  # 导入始祖
genealogy import -p "generation-02"  # 导入二世
# ... 继续其他世代

# 或者一次性导入所有
genealogy import
```

#### 3. 数据验证和导出
```bash
# 验证数据完整性
genealogy validate

# 导出为不同格式
genealogy export -f yaml -o family-tree.yaml
genealogy export -f json -o family-tree.json
```

### 故障排除

#### 常见问题

1. **数据库文件已存在**
   ```
   ⚠️  数据库文件已存在
   ```
   解决方案：删除现有数据库或使用不同的工作目录

2. **未找到 SQL 文件**
   ```
   ❌ 未找到 structured-sql 目录
   ```
   解决方案：确保 `structured-sql/` 目录存在且包含 SQL 文件

3. **初始化脚本缺失**
   ```
   ❌ 未找到 V1__initial.sql 初始化脚本
   ```
   解决方案：确保 `V1__initial.sql` 文件在项目根目录

#### 调试选项

使用 `-v` 选项启用详细日志：

```bash
genealogy -v init
genealogy -v import -p "generation-01"
```

### 开发者信息

- **项目结构**: 基于 Rust + Clap 构建
- **数据库**: SQLite 3.x
- **依赖管理**: Cargo workspace
- **支持平台**: Windows, macOS, Linux

### 贡献指南

1. Fork 项目
2. 创建功能分支
3. 提交更改
4. 创建 Pull Request

有关更多技术细节，请参考项目文档和源代码注释。