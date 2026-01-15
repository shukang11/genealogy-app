# 数据模型规范 (Data Schema)

## 1. Person Model

定义在 `persons.toml` 中的 `[[persons]]` 块。

```toml
[[persons]]
id = "gen01_zhangsan_001"  # 必填: 唯一标识符
name = "张三"              # 必填
gender = "male"            # 必填: male | female | unknown
birth_year = 1900          # 可选
death_year = 1980          # 可选
story = "..."              # 可选
photos = ["path/to/img"]   # 可选
```

## 2. Relationship Model

定义在 `persons.toml` 中的 `[[relationships]]` 块。

```toml
[[relationships]]
type = "adoption_out"      # 关系类型
biological_parent = "id1"  # 生父母ID
adoptive_parent = "id2"    # 养父母ID
adoptive_child = "id3"     # 养子女ID
notes = "..."
```

*(待补充完整的 Pydantic Schema 定义)*
