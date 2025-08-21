# test-family

这是一个使用族谱生成器创建的项目。

## 目录结构

- `genealogy.yaml` - 项目配置文件
- `family-index.yaml` - 人物和关系索引
- `世代N/` - 各世代数据目录
  - `persons.json` - 人物数据
  - `relationships.json` - 关系数据  
  - `resources/` - 媒体资源
- `output/` - 生成的族谱文件

## 使用方法

```bash
# 添加新世代
genealogy generation add 1

# 验证数据
genealogy validate

# 生成族谱
genealogy generate

# 本地预览
genealogy serve
```
