-- Initial schema for genealogy application
-- Creates all core tables for project database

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

-- Persons table
CREATE TABLE persons (
    id TEXT PRIMARY KEY,
    genealogy_id TEXT NOT NULL,  -- 新增：关联到特定族谱
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    middle_name TEXT,
    gender TEXT NOT NULL CHECK (gender IN ('male', 'female', 'unknown')),
    birth_date DATETIME,
    death_date DATETIME,
    birth_place TEXT,
    death_place TEXT,
    occupation TEXT,
    biography TEXT,
    avatar TEXT,
    is_living BOOLEAN NOT NULL DEFAULT 1,
    privacy TEXT NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'family', 'private')),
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
    genealogy_id TEXT NOT NULL,  -- 新增：关联到特定族谱
    name TEXT,
    family_type TEXT NOT NULL DEFAULT 'nuclear',
    description TEXT,
    established_date DATETIME,
    dissolved_date DATETIME,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (genealogy_id) REFERENCES genealogies(id) ON DELETE CASCADE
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
CREATE INDEX idx_persons_genealogy_id ON persons(genealogy_id);
CREATE INDEX idx_persons_name ON persons(last_name, first_name);
CREATE INDEX idx_persons_birth_date ON persons(birth_date);
CREATE INDEX idx_persons_gender ON persons(gender);
CREATE INDEX idx_relationships_genealogy_id ON relationships(genealogy_id);
CREATE INDEX idx_relationships_person1 ON relationships(person1_id);
CREATE INDEX idx_relationships_person2 ON relationships(person2_id);
CREATE INDEX idx_relationships_type ON relationships(relationship_type);
CREATE INDEX idx_families_genealogy_id ON families(genealogy_id);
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