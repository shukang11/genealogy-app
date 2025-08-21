"""
Setup script for genealogy generator
"""

from setuptools import setup, find_packages

with open("requirements.txt", "r", encoding="utf-8") as f:
    requirements = [line.strip() for line in f if line.strip() and not line.startswith("#")]

setup(
    name="genealogy-generator",
    version="0.1.0",
    author="Claude Code",
    description="族谱生成器 - 将结构化家族数据转换为精美族谱",
    long_description_content_type="text/markdown",
    packages=find_packages(),
    install_requires=requirements,
    entry_points={
        'console_scripts': [
            'genealogy=genealogy.cli:cli',
        ],
    },
    python_requires=">=3.8",
    classifiers=[
        "Development Status :: 3 - Alpha",
        "Intended Audience :: End Users/Desktop",
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.8",
        "Programming Language :: Python :: 3.9",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
    ],
    package_data={
        'genealogy': [
            'templates/html/*.html',
            'templates/project_template/*',
        ],
    },
    include_package_data=True,
)