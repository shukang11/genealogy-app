# 族谱数据格式改进详细设计方案

## 项目目标
重新设计族谱数据格式为TOML，实现无冗余的世代分层存储，提供更友好的维护体验。

## 核心设计原则
- **简单健壮**：专注核心功能，避免过度设计
- **无冗余存储**：每个人的详细信息只存储在其所属世代
- **系统推导**：跨世代关系自动推导，减少维护负担
- **开发阶段**：直接实现新格式，无需考虑向后兼容

## 阶段划分与验收标准

### 第一阶段：新格式基础实现 (Week 1)
**目标**：实现TOML格式解析和数据模型重构

**交付内容**：
1. TOML解析器实现 (`genealogy/parsers/toml_parser.py`)
2. 重构数据模型适配新格式（关系融合到persons）
3. 更新CLI命令支持新格式
4. 新的目录结构支持（gen01_xxx格式）

**验收标准**：
- [ ] 能够正确解析TOML格式的persons文件
- [ ] 数据模型支持关系直接存储在Person中
- [ ] `genealogy init` 创建新格式的项目结构
- [ ] `genealogy validate` 支持TOML验证
- [ ] `genealogy generate` 支持TOML输入生成HTML
- [ ] 新test-family项目使用TOML格式验证通过

### 第二阶段：关系推导系统 (Week 2)
**目标**：实现无冗余的跨世代关系推导

**交付内容**：
1. 关系推导引擎（自动推导父母关系）
2. ID规范化和生成工具
3. 增强的数据验证规则
4. 配偶关系双向验证

**验收标准**：
- [ ] 系统能自动推导父母关系（从上一世代的children字段）
- [ ] 配偶关系双向验证和一致性检查
- [ ] ID生成工具：`genealogy id generate --name "张三" --gen 3`
- [ ] 数据完整性验证（年龄逻辑、关系一致性）
- [ ] 复杂家族关系（多代、多子女）推导正确

### 第三阶段：用户体验和工具完善 (Week 3)
**目标**：提供完善的开发和维护工具

**交付内容**：
1. TOML模板生成工具
2. 详细的格式说明和注释
3. 数据验证和错误诊断改进
4. 完整测试用例

**验收标准**：
- [ ] `genealogy template --init gen01` 生成带详细注释的模板
- [ ] `genealogy validate --verbose` 提供详细的错误诊断
- [ ] 完整的TOML格式说明（内嵌在模板注释中）
- [ ] test-family项目包含多种复杂关系场景
- [ ] 所有核心功能通过集成测试

## 新格式设计

### 目录结构
```
my-family/
├── genealogy.yaml              # 项目配置
├── family-index.yaml          # 自动生成索引
├── gen01_始祖世代/
│   ├── persons.toml           # 人物数据（TOML格式）
│   └── resources/             # 照片等资源
│       └── portrait.jpg
├── gen02_文字辈/
│   ├── persons.toml
│   └── resources/
└── output/                    # 生成的文件
    └── family-tree.html
```

### TOML格式设计

#### 基本结构
```toml
# gen01_始祖世代/persons.toml
# ================================
# 族谱数据文件 - 第一世代
# 维护说明：
# - ID格式：gen{世代}_{姓名拼音}_{序号}
# - 关系类型：spouses(配偶), children(子女)
# - 年份：公历年，不确定可留空
# ================================

[meta]
generation_name = "第一世"      # 世代名称
character = "始"               # 字辈（可选）
notes = "从山东迁徙而来"        # 备注（可选）

# ================================
# 人物列表
# ================================

[[persons]]
id = "gen01_zhang_shizu_001"
name = "张始祖"
gender = "male"                # male/female
birth_year = 1850             # 公历年，可选
death_year = 1920             # 公历年，可选
story = "从山东迁至此地，以农为业"  # 人物故事，可选
photos = ["resources/portrait.jpg"]      # 照片文件名列表，相对于resources目录

# 关系定义（使用对方ID）
spouses = ["gen01_zhou_shi_001"]  # 配偶列表
children = [                      # 子女列表（仅ID，详细信息在对应世代）
    "gen02_zhang_wensheng_001",
    "gen02_zhang_wenqi_002"
]

[[persons]]
id = "gen01_zhou_shi_001"
name = "周氏"
gender = "female"
birth_year = 1852
death_year = 1918
story = "贤内助"
spouses = ["resources/gen01_zhang_shizu_001"]  # 配偶关系双向存储
# children可省略，从配偶推导
```

### 关系推导规则

#### 存储规则
1. **唯一存储**：每个人的详细信息只存储在其所属世代
2. **ID引用**：跨世代关系使用ID引用，不存储详细信息
3. **配偶双向**：夫妻关系在同世代双向存储，便于验证一致性
4. **父子单向**：父母→子女关系，子女的父母信息通过系统推导

#### 推导逻辑
```python
def get_parents(person_id):
    """从上一世代的children字段推导父母"""
    generation = extract_generation_number(person_id)
    parent_generation = f"gen{generation-1:02d}"
    
    # 在上一世代中查找children包含此ID的人物
    for parent in load_generation_persons(parent_generation):
        if person_id in parent.children:
            yield parent.id

def validate_spouse_consistency(person1, person2):
    """验证配偶关系一致性"""
    return (person2.id in person1.spouses and
            person1.id in person2.spouses)
```

### 验证规则配置

#### genealogy.yaml 扩展
```yaml
project:
  name: "my-family"
  version: "1.0"
  description: "我的家族族谱"

# 数据验证规则
validation:
  # 基础逻辑规则
  basic_rules:
    - id: "death_after_birth"
      rule: "death_year >= birth_year"
      message: "卒年不能早于生年"
      
    - id: "parent_child_age"
      rule: "parent.birth_year + 12 <= child.birth_year"
      message: "父母生育年龄不能小于12岁"
      
    - id: "spouse_age_gap"
      rule: "abs(spouse1.birth_year - spouse2.birth_year) <= 50"
      message: "配偶年龄差异过大（超过50岁）"
      severity: "warning"  # error/warning
  
  # 必填字段
  required_fields: ["id", "name", "gender"]
  
  # ID生成规则
  id_pattern:
    format: "gen{generation:02d}_{pinyin}_{number:03d}"
    example: "gen01_zhang_shizu_001"
    description: |
      格式说明：
      - gen{generation}: 世代号，两位数，如gen01
      - {pinyin}: 姓名拼音，全小写，下划线连接
      - {number}: 三位序号，从001开始

# 输出配置保持不变
output:
  html:
    template: "modern"
    include_photos: true
    include_stories: true
```

## 核心功能更新

### CLI命令调整

#### 1. genealogy init
```bash
# 创建新格式项目
genealogy init my-family --format toml

# 生成的结构
my-family/
├── genealogy.yaml
├── gen01_第一世/
│   ├── persons.toml  # 包含详细注释的模板
│   └── resources/
```

#### 2. genealogy generation
```bash
# 添加新世代
genealogy generation add 2 --name "文字辈"
# 创建 gen02_文字辈/ 目录和persons.toml模板

# 列出所有世代
genealogy generation list
```

#### 3. genealogy id
```bash
# 生成规范ID
genealogy id generate --name "张三" --gen 2
# 输出: gen02_zhang_san_001

# 验证ID格式
genealogy id validate gen01_zhang_shizu_001
```

#### 4. genealogy template
```bash
# 生成模板文件
genealogy template --init gen01
# 在gen01_xxx/目录创建带详细注释的persons.toml

# 显示模板内容
genealogy template --show
```

#### 5. genealogy validate
```bash
# 基础验证
genealogy validate

# 详细验证报告
genealogy validate --verbose

# 特定规则验证
genealogy validate --rules age_logic,relationships
```

## 实现路径

### Phase 1: 基础架构 (Days 1-7)

#### Day 1-2: TOML解析器
- [ ] 创建 `genealogy/parsers/toml_parser.py`
- [ ] 实现TOML文件读写
- [ ] 处理中文路径和编码问题

#### Day 3-4: 数据模型重构
- [ ] 修改 `genealogy/core/models.py`
- [ ] Person类增加spouses和children字段
- [ ] 移除独立的Relationship模型

#### Day 5-6: CLI命令更新
- [ ] 更新 `genealogy/cli.py`
- [ ] init命令支持TOML格式
- [ ] validate和generate命令适配

#### Day 7: 集成测试
- [ ] 创建新格式的test-family-toml项目
- [ ] 验证基础功能

### Phase 2: 关系推导 (Days 8-14)

#### Day 8-9: 推导引擎
- [ ] 实现 `genealogy/core/relationship_resolver.py`
- [ ] 父母关系自动推导
- [ ] 关系图构建

#### Day 10-11: ID工具
- [ ] 实现ID生成和验证
- [ ] 拼音转换功能
- [ ] ID唯一性检查

#### Day 12-13: 验证增强
- [ ] 实现复杂验证规则
- [ ] 配偶关系一致性检查
- [ ] 跨世代关系验证

#### Day 14: 功能测试
- [ ] 复杂关系场景测试
- [ ] 性能测试

### Phase 3: 用户体验 (Days 15-21)

#### Day 15-16: 模板系统
- [ ] 实现template命令
- [ ] 生成带注释的TOML模板
- [ ] 多语言注释支持

#### Day 17-18: 错误诊断
- [ ] 友好的错误信息
- [ ] 修复建议
- [ ] 详细的验证报告

#### Day 19-20: 测试完善
- [ ] 单元测试覆盖
- [ ] 集成测试场景
- [ ] 边界情况测试
