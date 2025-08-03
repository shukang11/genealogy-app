-- Add enhanced fields to persons table for traditional genealogy support
-- Version 2 migration: courtesy names, aliases, generation info, fuzzy dates

-- Add new columns to persons table
ALTER TABLE persons ADD COLUMN courtesy_name TEXT;  -- 字号，如"字奎山"
ALTER TABLE persons ADD COLUMN aliases TEXT;  -- 别名，JSON格式存储
ALTER TABLE persons ADD COLUMN generation INTEGER;  -- 世代，如第五世为5
ALTER TABLE persons ADD COLUMN generation_method TEXT CHECK (generation_method IN ('auto', 'manual', 'paternal', 'maternal'));  -- 世代确定方式
ALTER TABLE persons ADD COLUMN generation_notes TEXT;  -- 世代备注，解释特殊情况
ALTER TABLE persons ADD COLUMN birth_year_text TEXT;  -- 模糊年代文本，如"明朝末年"
ALTER TABLE persons ADD COLUMN death_year_text TEXT;  -- 模糊年代文本

-- Create additional indexes for new fields
CREATE INDEX idx_persons_generation ON persons(generation);
CREATE INDEX idx_persons_generation_method ON persons(generation_method);
CREATE INDEX idx_persons_courtesy_name ON persons(courtesy_name);

-- Update any existing persons to have default generation_method as 'auto'
UPDATE persons SET generation_method = 'auto' WHERE generation IS NOT NULL AND generation_method IS NULL;