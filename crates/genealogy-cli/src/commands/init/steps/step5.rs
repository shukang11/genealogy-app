use anyhow::Result;
use std::path::PathBuf;
use tracing::debug;

/// 创建 Step 5: 最终交付生成目录
pub async fn create_step5_delivery(workspace: &PathBuf) -> Result<()> {
    let dir_path = workspace.join("step-5-最终交付生成");
    if !dir_path.exists() {
        std::fs::create_dir_all(&dir_path)?;
        debug!("创建目录: {}", dir_path.display());
    }

    let sub_dirs = [
        "离线HTML包",
        "打印PDF版本"
    ];

    for sub_dir in &sub_dirs {
        std::fs::create_dir_all(&dir_path.join(sub_dir))?;
    }

    let readme_content = r#"# Step 5: 最终交付生成

## 🎯 目录作用
生成两种主要格式的族谱：离线HTML包（推荐）和打印PDF版本。

## 📦 交付产品

### 离线HTML包/ ⭐ 强烈推荐
**为什么推荐HTML包？**
- 双击即可打开，无需安装软件
- 支持手机、平板查看
- 包含搜索功能和交互式族谱图
- 完全离线使用，便于传承

**功能特性**
- 全文搜索人物信息
- 点击查看人物详情
- 族谱图交互浏览
- 照片画廊功能

### 打印PDF版本/ 📄 传统选择
**适合场景**
- 需要打印装订成册
- 传统阅读习惯
- 长期纸质保存

**特点**
- 高质量排版设计
- 适合A4打印
- 包含完整目录索引

## 🔧 生成命令

```bash
# 生成HTML包（推荐）
genealogy export html

# 生成PDF版本
genealogy export pdf

# 同时生成两种格式
genealogy export all
```

## ✅ 完成检查单

- [ ] HTML包可以正常打开
- [ ] 搜索功能工作正常
- [ ] 族谱图显示完整
- [ ] PDF排版无错误
- [ ] 家族成员确认内容准确

## 🎊 项目完成！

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