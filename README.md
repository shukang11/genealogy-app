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