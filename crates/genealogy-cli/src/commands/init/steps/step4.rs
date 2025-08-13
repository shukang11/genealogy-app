use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 4: 族谱产品生成目录
pub async fn create_step4_product(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-4-族谱产品生成");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = ["PDF版本", "交互式HTML", "其他格式"];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 4: 族谱产品生成

## 🎯 目录作用
基于Step 3的数据配置，生成最终的族谱产品：PDF和交互式HTML。

## 📁 产品输出结构

### PDF版本/ 📄 传统格式
- `完整版族谱.pdf` - 包含所有信息的完整版本
- `简化版族谱.pdf` - 隐私保护的公开版本
- `分代族谱/` - 按世代分册的PDF文件

### 交互式HTML/ 🌐 现代体验
- `index.html` - 主入口页面
- `family-tree.html` - 交互式族谱图
- `person-details/` - 人物详情页面
- `assets/` - 静态资源（CSS、JS、图片）
- `data/` - JSON数据文件

### 其他格式/ 📊 扩展功能
- `族谱统计报告.xlsx` - 统计分析表格
- `关系网络图.svg` - 可缩放的关系图

## 🎨 模板配置

### 支持的样式模板
- **传统模板**: 经典黑白排版，适合打印装订
- **现代模板**: 彩色版式，适合电子阅读
- **简约模板**: 极简风格，信息密度高

### 配置文件（按需生成）
- `template.yaml` - 模板配置
- `export.yaml` - 导出设置  
- `privacy.yaml` - 隐私保护规则

**大多数用户无需手动修改这些文件**

## 🔧 生成命令

```bash
# 生成所有格式
genealogy export all

# 仅生成PDF
genealogy export pdf

# 仅生成HTML
genealogy export html

# 使用特定模板
genealogy export html --template modern
genealogy export pdf --template traditional
```

## 🎯 默认设置
- 字体：宋体（确保兼容性）
- 格式：PDF + 离线HTML包
- 隐私：在世人员信息自动保护
- 排版：适合A4打印

## 💡 设计特点

### HTML版本优势 ⭐ 推荐
- 双击即可打开，无需安装软件
- 支持手机、平板查看
- 包含搜索功能和交互式族谱图
- 完全离线使用，便于传承

### PDF版本优势
- 高质量排版设计
- 适合打印装订成册
- 传统阅读习惯
- 长期纸质保存

## ✅ 生成检查单

- [ ] PDF排版无错误
- [ ] HTML可以正常打开
- [ ] 搜索功能工作正常
- [ ] 族谱图显示完整
- [ ] 媒体文件正确加载
- [ ] 家族成员确认内容准确

## ➡️ 项目完成

**恭喜！您已完成族谱数字化！**

💡 **使用建议**：
- 主要使用HTML包（功能最全）
- PDF作为备份和打印使用
- 定期备份原始数据库文件

📱 **分享方式**：
- HTML包：可以通过微信、邮件等方式发送
- PDF：适合打印或在线阅读

---
**传承意义**: 您成功将珍贵的家族历史数字化，为后代留下了宝贵财富！
"#;

    let readme_path = dir_path.join("README.md");
    std::fs::write(&readme_path, readme_content)?;
    Ok(())
}