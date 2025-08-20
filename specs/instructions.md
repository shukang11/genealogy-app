-- Initial schema for genealogy application
-- Creates all core tables for project database with traditional Chinese genealogy enhancements

-- Projects table (stored in main database)
-- Note: This table exists in the main app database, not project databases
-- CREATE TABLE projects (
--     id TEXT PRIMARY KEY,
--     name TEXT NOT NULL,
--     description TEXT,
--     database_path TEXT NOT NULL,
--     thumbnail TEXT,
--     last_opened_at DATETIME,
--     created_at DATETIME NOT NULL,
--     updated_at DATETIME NOT NULL,
--     total_genealogies INTEGER NOT NULL DEFAULT 0,
--     total_persons INTEGER NOT NULL DEFAULT 0,
--     total_families INTEGER NOT NULL DEFAULT 0,
--     total_events INTEGER NOT NULL DEFAULT 0,
--     total_media INTEGER NOT NULL DEFAULT 0
-- );

-- Genealogies table
CREATE TABLE genealogies (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    root_person_id TEXT,
    thumbnail TEXT,
    last_opened_at DATETIME,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    total_persons INTEGER NOT NULL DEFAULT 0,
    total_families INTEGER NOT NULL DEFAULT 0,
    total_events INTEGER NOT NULL DEFAULT 0,
    total_media INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (root_person_id) REFERENCES persons(id) ON DELETE SET NULL
);

-- Generation schema table for managing generation characters
CREATE TABLE generation_schema (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,
    generation_number INTEGER NOT NULL,
    generation_character TEXT, -- 辈分字："联"、"世"、"树"、"德"等
    generation_name TEXT, -- 世代名称："第一世"、"第二世"
    notes TEXT,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE,
    UNIQUE(genealogy_id, generation_number)
);

-- Persons table with traditional genealogy enhancements
CREATE TABLE persons (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 关联到特定族谱
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    middle_name TEXT,
    courtesy_name TEXT,  -- 字号，如"字奎山"
    aliases TEXT,  -- 别名，JSON格式存储
    gender TEXT NOT NULL CHECK (gender IN ('male', 'female', 'unknown')),
    birth_date DATETIME,
    death_date DATETIME,
    birth_year_text TEXT,  -- 模糊年代文本，如"明朝末年"
    death_year_text TEXT,  -- 模糊年代文本
    birth_place TEXT,
    death_place TEXT,
    residence TEXT, -- 居住地（如："住北京香山"）
    occupation TEXT,
    biography TEXT,
    avatar TEXT,
    is_living BOOLEAN NOT NULL DEFAULT 1,
    privacy TEXT NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'family', 'private')),
    generation INTEGER,  -- 世代，如第五世为5
    generation_method TEXT DEFAULT 'auto' CHECK (generation_method IN ('auto', 'manual', 'paternal', 'maternal')),  -- 世代确定方式
    generation_notes TEXT,  -- 世代备注，解释特殊情况
    birth_order INTEGER, -- 排行：1=长子，2=次子
    birth_order_text TEXT, -- 排行文本："长子"、"次子"、"长女"
    adoption_status TEXT DEFAULT 'biological' CHECK (adoption_status IN ('biological', 'adopted_in', 'adopted_out')), 
    adoption_from_person_id TEXT, -- 承嗣来源（如：守荣承嗣自文昇）
    adoption_to_person_id TEXT, -- 出嗣去向（如：守荣出嗣给文起）
    adoption_notes TEXT, -- 出嗣/承嗣备注
    married_out_to TEXT, -- 女性外嫁到哪个家族（如："适于务刘公"）
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE
);

-- Relationships table
CREATE TABLE relationships (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 新增：关联到特定族谱
    person1_id TEXT NOT NULL,
    person2_id TEXT NOT NULL,
    relationship_type TEXT NOT NULL,
    start_date DATETIME,
    end_date DATETIME,
    notes TEXT,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE,
    FOREIGN KEY (person1_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (person2_id) REFERENCES persons(id) ON DELETE CASCADE,
    UNIQUE(person1_id, person2_id, relationship_type)
);

-- Families table
CREATE TABLE families (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 关联到特定族谱
    name TEXT,
    family_type TEXT NOT NULL DEFAULT 'nuclear',
    description TEXT,
    established_date DATETIME,
    dissolved_date DATETIME,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE
);

-- Spouse relationships table for complex marriage handling
CREATE TABLE spouse_relationships (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,
    husband_id TEXT NOT NULL,
    wife_id TEXT NOT NULL,
    marriage_order INTEGER NOT NULL DEFAULT 1, -- 1=正室，2=继室，3=侧室
    marriage_type TEXT DEFAULT 'primary' CHECK (marriage_type IN ('primary', 'secondary', 'concubine')),
    marriage_date DATETIME,
    marriage_date_text TEXT, -- 模糊日期文本
    divorce_date DATETIME,
    death_end_date DATETIME, -- 因死亡结束的婚姻
    notes TEXT,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE,
    FOREIGN KEY (husband_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (wife_id) REFERENCES persons(id) ON DELETE CASCADE,
    UNIQUE(husband_id, wife_id)
);

-- Family members table (many-to-many relationship)
CREATE TABLE family_members (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    person_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('father', 'mother', 'child', 'spouse', 'other')),
    joined_date DATETIME,
    left_date DATETIME,
    notes TEXT,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    UNIQUE(family_id, person_id, role)
);

-- Events table
CREATE TABLE events (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 新增：关联到特定族谱
    person_id TEXT,
    family_id TEXT,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATETIME,
    location TEXT,
    source TEXT,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    CHECK ((person_id IS NOT NULL) OR (family_id IS NOT NULL))
);

-- Media table
CREATE TABLE media (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 新增：关联到特定族谱
    person_id TEXT,
    family_id TEXT,
    event_id TEXT,
    media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'document', 'video', 'audio', 'other')),
    title TEXT NOT NULL,
    description TEXT,
    file_path TEXT NOT NULL,
    file_size INTEGER,
    mime_type TEXT,
    uploaded_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX idx_genealogies_project_id ON genealogies(project_id);
CREATE INDEX idx_genealogies_root_person_id ON genealogies(root_person_id);

CREATE INDEX idx_generation_schema_genealogy ON generation_schema(genealogy_id);
CREATE INDEX idx_generation_schema_generation ON generation_schema(generation_number);

CREATE INDEX idx_persons_genealogy_id ON persons(genealogy_id);
CREATE INDEX idx_persons_name ON persons(last_name, first_name);
CREATE INDEX idx_persons_birth_date ON persons(birth_date);
CREATE INDEX idx_persons_gender ON persons(gender);
CREATE INDEX idx_persons_generation ON persons(generation);
CREATE INDEX idx_persons_generation_method ON persons(generation_method);
CREATE INDEX idx_persons_courtesy_name ON persons(courtesy_name);
CREATE INDEX idx_persons_birth_order ON persons(birth_order);
CREATE INDEX idx_persons_adoption_status ON persons(adoption_status);
CREATE INDEX idx_persons_adoption_from ON persons(adoption_from_person_id);
CREATE INDEX idx_persons_adoption_to ON persons(adoption_to_person_id);
CREATE INDEX idx_persons_residence ON persons(residence);

CREATE INDEX idx_relationships_genealogy_id ON relationships(genealogy_id);
CREATE INDEX idx_relationships_person1 ON relationships(person1_id);
CREATE INDEX idx_relationships_person2 ON relationships(person2_id);
CREATE INDEX idx_relationships_type ON relationships(relationship_type);

CREATE INDEX idx_families_genealogy_id ON families(genealogy_id);

CREATE INDEX idx_spouse_relationships_genealogy ON spouse_relationships(genealogy_id);
CREATE INDEX idx_spouse_relationships_husband ON spouse_relationships(husband_id);
CREATE INDEX idx_spouse_relationships_wife ON spouse_relationships(wife_id);
CREATE INDEX idx_spouse_relationships_order ON spouse_relationships(marriage_order);

CREATE INDEX idx_family_members_family_id ON family_members(family_id);
CREATE INDEX idx_family_members_person_id ON family_members(person_id);
CREATE INDEX idx_family_members_role ON family_members(role);

CREATE INDEX idx_events_genealogy_id ON events(genealogy_id);
CREATE INDEX idx_events_person_id ON events(person_id);
CREATE INDEX idx_events_family_id ON events(family_id);
CREATE INDEX idx_events_type ON events(event_type);
CREATE INDEX idx_events_date ON events(event_date);

CREATE INDEX idx_media_genealogy_id ON media(genealogy_id);
CREATE INDEX idx_media_person_id ON media(person_id);
CREATE INDEX idx_media_family_id ON media(family_id);
CREATE INDEX idx_media_event_id ON media(event_id);
CREATE INDEX idx_media_type ON media(media_type);

以上是我设计的核心数据库结构，包括了族谱应用所需的主要数据表和索引。通过这些设计，我们可以高效地管理和查询家族信息，确保应用的性能和可扩展性

现在我想实现的项目是，一个多阶段的族谱数据处理流程

首先接到这个需求的时候，拿到的资料是零散的，并不是结构化的，可能包括纸质文档电子文档或一些零散的文本文件等

第一个想法就是先把这些非结构化的数据转变成结构化的数据格式。方便我们做数据检查和数据录入。

我们最终交付的产品应该是一个可交互的HTML。或者是一个只读的PDF文档。

中间可能会有一些。中间步骤。啊，这些你可以去思考一下可能会需要哪些，并且这些数据我们应该如何处理。应该设定哪些数据结构？

你可以先思考一下，然后我们讨论一下看有没有一个比较好的方案。

我并不是说要有一个非常程式化的东西，比如说一个界面化的东西，它可以是一个命令行的工具。啊，多个阶段可以是多个文件夹。我这里我只关注最终的产物。 HTML或PDF文件是否是正确的？