# 环境搭建指南

## 系统要求
- Python 3.12 或更高版本
- 推荐使用 Windows (PowerShell) 或 Linux/macOS

## 开发环境配置

1. **安装 uv** (推荐)
   ```bash
   pip install uv
   ```

2. **安装依赖**
   ```bash
   uv sync
   # 或者使用标准 pip
   pip install -e .
   ```

3. **运行测试**
   ```bash
   pytest
   ```
