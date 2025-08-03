-- V3: Traditional Chinese Genealogy Enhancements
-- Add enhanced fields for traditional genealogy support

-- Add new columns to persons table for traditional genealogy
ALTER TABLE persons ADD COLUMN birth_order INTEGER; -- 排行：1=长子，2=次子
ALTER TABLE persons ADD COLUMN birth_order_text TEXT; -- 排行文本："长子"、"次子"、"长女"
ALTER TABLE persons ADD COLUMN adoption_status TEXT CHECK (adoption_status IN ('biological', 'adopted_in', 'adopted_out')); 
ALTER TABLE persons ADD COLUMN adoption_from_person_id TEXT; -- 承嗣来源（如：守荣承嗣自文昇）
ALTER TABLE persons ADD COLUMN adoption_to_person_id TEXT; -- 出嗣去向（如：守荣出嗣给文起）
ALTER TABLE persons ADD COLUMN adoption_notes TEXT; -- 出嗣/承嗣备注
ALTER TABLE persons ADD COLUMN residence TEXT; -- 居住地（如："住北京香山"）
ALTER TABLE persons ADD COLUMN married_out_to TEXT; -- 女性外嫁到哪个家族（如："适于务刘公"）

-- Create spouse relationships table for complex marriage handling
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

-- Create generation schema table for managing generation characters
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

-- Add indexes for better performance
CREATE INDEX idx_persons_birth_order ON persons(birth_order);
CREATE INDEX idx_persons_adoption_status ON persons(adoption_status);
CREATE INDEX idx_persons_adoption_from ON persons(adoption_from_person_id);
CREATE INDEX idx_persons_adoption_to ON persons(adoption_to_person_id);
CREATE INDEX idx_persons_residence ON persons(residence);

CREATE INDEX idx_spouse_relationships_genealogy ON spouse_relationships(genealogy_id);
CREATE INDEX idx_spouse_relationships_husband ON spouse_relationships(husband_id);
CREATE INDEX idx_spouse_relationships_wife ON spouse_relationships(wife_id);
CREATE INDEX idx_spouse_relationships_order ON spouse_relationships(marriage_order);

CREATE INDEX idx_generation_schema_genealogy ON generation_schema(genealogy_id);
CREATE INDEX idx_generation_schema_generation ON generation_schema(generation_number);

-- Add foreign key constraints for adoption relationships
-- Note: These are added as separate statements to handle potential circular references
-- ALTER TABLE persons ADD CONSTRAINT fk_adoption_from 
--     FOREIGN KEY (adoption_from_person_id) REFERENCES persons(id) ON DELETE SET NULL;
-- ALTER TABLE persons ADD CONSTRAINT fk_adoption_to 
--     FOREIGN KEY (adoption_to_person_id) REFERENCES persons(id) ON DELETE SET NULL;

-- Update any existing persons to have default adoption status
UPDATE persons SET adoption_status = 'biological' WHERE adoption_status IS NULL;
UPDATE persons SET birth_order = 1 WHERE birth_order IS NULL AND gender = 'male';

-- Insert default generation schema for genealogies that might need it
-- (This would be handled by application logic, but commented here for reference)
-- INSERT INTO generation_schema (id, genealogy_id, generation_number, generation_character, generation_name, created_at)
-- SELECT 
--     LOWER(HEX(RANDOMBLOB(16))),
--     id,
--     1,
--     '联',
--     '第一世',
--     datetime('now')
-- FROM genealogies WHERE id NOT IN (SELECT DISTINCT genealogy_id FROM generation_schema);