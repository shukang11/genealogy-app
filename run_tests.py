#!/usr/bin/env python3
"""
族谱项目测试运行器

使用方法:
    python run_tests.py                    # 运行基本测试
    python run_tests.py --all              # 运行所有测试
    python run_tests.py --coverage         # 运行测试并生成覆盖率报告
    python run_tests.py --verbose          # 详细输出
"""

import subprocess
import sys
import argparse
from pathlib import Path


def run_command(cmd, description=""):
    """运行命令并处理输出"""
    if description:
        print(f"\n运行: {description}")
        print("=" * 50)
    
    try:
        result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
        
        # 输出标准输出
        if result.stdout:
            print(result.stdout)
        
        # 输出错误信息
        if result.stderr and result.returncode != 0:
            print(f"错误: {result.stderr}", file=sys.stderr)
        
        return result.returncode == 0
    
    except Exception as e:
        print(f"命令执行失败: {e}", file=sys.stderr)
        return False


def run_basic_tests(verbose=False):
    """运行基本测试"""
    cmd = "uv run pytest tests/test_basic.py tests/test_core/test_id_manager_simple.py"
    if verbose:
        cmd += " -v"
    else:
        cmd += " -q"
    
    return run_command(cmd, "运行核心功能测试")


def run_all_tests(verbose=False):
    """运行所有可用的测试"""
    # 基本测试
    basic_success = run_basic_tests(verbose)
    
    # 检查其他测试文件
    test_files = [
        "tests/test_cli.py",
        # 其他测试模块可以在这里添加
    ]
    
    all_success = basic_success
    
    for test_file in test_files:
        if Path(test_file).exists():
            cmd = f"uv run pytest {test_file}"
            if verbose:
                cmd += " -v"
            else:
                cmd += " -q"
            
            success = run_command(cmd, f"运行 {test_file}")
            all_success = all_success and success
    
    return all_success


def run_with_coverage(verbose=False):
    """运行测试并生成覆盖率报告"""
    cmd = "uv run pytest tests/test_basic.py tests/test_core/test_id_manager_simple.py --cov=genealogy --cov-report=term-missing --cov-report=html"
    if verbose:
        cmd += " -v"
    
    success = run_command(cmd, "运行测试并生成覆盖率报告")
    
    if success:
        print("\n覆盖率报告已生成:")
        print("   - 终端报告: 上面显示")
        print("   - HTML报告: htmlcov/index.html")
    
    return success


def check_environment():
    """检查测试环境"""
    print("检查测试环境...")
    
    # 检查uv
    if not run_command("uv --version", ""):
        print("错误: uv 未安装或不可用")
        return False
    
    # 检查pytest
    result = subprocess.run("uv run pytest --version", shell=True, capture_output=True, text=True)
    if result.returncode != 0:
        print("错误: pytest 未安装或不可用")
        return False
    
    print("环境检查通过")
    return True


def main():
    parser = argparse.ArgumentParser(description="族谱项目测试运行器")
    parser.add_argument("--all", action="store_true", help="运行所有测试")
    parser.add_argument("--coverage", action="store_true", help="运行测试并生成覆盖率报告")
    parser.add_argument("-v", "--verbose", action="store_true", help="详细输出")
    
    args = parser.parse_args()
    
    print("族谱项目测试运行器")
    print("=" * 50)
    
    # 检查环境
    if not check_environment():
        sys.exit(1)
    
    # 根据参数运行相应的测试
    success = False
    
    if args.coverage:
        success = run_with_coverage(args.verbose)
    elif args.all:
        success = run_all_tests(args.verbose)
    else:
        success = run_basic_tests(args.verbose)
    
    # 输出结果
    print("\n" + "=" * 50)
    if success:
        print("所有测试通过!")
    else:
        print("测试失败，请检查上面的错误信息")
        sys.exit(1)


if __name__ == "__main__":
    main()