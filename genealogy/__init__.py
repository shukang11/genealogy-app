"""
族谱生成器 - 将结构化家族数据转换为精美族谱

支持按世代分层的数据管理和多格式输出。
"""

__version__ = "0.1.0"
__author__ = "Claude Code"

from .core.generator import Generator
from .core.project import Project
from .core.validator import Validator

__all__ = ["Generator", "Project", "Validator"]