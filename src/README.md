# 前端架构文档

## 概述

本项目前端采用现代化的 React + TypeScript 架构，结合 Tauri 提供的原生能力，实现了完整的族谱管理应用前端。

## 技术栈

### 核心框架
- **React 18** - 用户界面框架
- **TypeScript** - 类型安全的 JavaScript 超集
- **Vite** - 快速的构建工具
- **Tauri** - 跨平台桌面应用框架

### 状态管理
- **Zustand** - 轻量级状态管理库
- **@tanstack/react-query** - 数据获取、缓存和同步

### 表单处理
- **react-hook-form** - 高性能表单库
- **@hookform/resolvers** - 表单验证解析器
- **zod** - TypeScript 优先的模式验证

### 工具库
- **uuid** - UUID 生成和处理

## 项目结构

```
src/
├── api/                    # Tauri API 封装层
│   └── index.ts           # 统一的 API 接口
├── context/               # React Context
│   └── TauriContext.tsx   # Tauri API 和 QueryClient 提供者
├── hooks/                 # 自定义 React Hooks
│   ├── index.ts          # Hooks 统一导出
│   ├── useProjects.ts    # 项目管理相关 hooks
│   ├── useGenealogies.ts # 族谱管理相关 hooks
│   ├── usePersons.ts     # 人员管理相关 hooks
│   ├── useSearch.ts      # 搜索功能相关 hooks
│   └── useStats.ts       # 统计功能相关 hooks
├── store/                 # Zustand 状态管理
│   └── index.ts          # 应用状态和过滤状态
├── types/                 # TypeScript 类型定义
│   └── index.ts          # 所有类型定义
├── App.tsx               # 主应用组件
└── main.tsx             # 应用入口点
```

## 架构设计

### 1. API 层 (`src/api/`)

封装了所有与后端 Rust 代码的通信，提供类型安全的 API 接口：

```typescript
// 示例：项目管理 API
export const projectApi = {
  async create(input: CreateProjectInput): Promise<Project> {
    return invoke('create_project', { input });
  },
  async getAll(): Promise<Project[]> {
    return invoke('get_projects');
  },
  // ... 其他方法
};
```

### 2. Context 层 (`src/context/`)

提供应用级别的状态和依赖注入：

- **TauriApiContext**: 提供 Tauri API 访问
- **QueryClientProvider**: 提供 React Query 功能
- **AppProviders**: 组合所有 Provider

### 3. Hooks 层 (`src/hooks/`)

封装业务逻辑，提供声明式的数据访问接口：

```typescript
// 示例：使用项目管理 hooks
function ProjectList() {
  const { data: projects, isLoading, error } = useProjects();
  const createProject = useCreateProject();
  
  const handleCreate = async (input: CreateProjectInput) => {
    await createProject.mutateAsync(input);
  };
  
  // ... 组件逻辑
}
```

### 4. 状态管理 (`src/store/`)

使用 Zustand 管理全局状态：

- **AppState**: 应用级状态（当前项目、族谱、UI 状态等）
- **FilterState**: 搜索和过滤状态

```typescript
// 示例：使用应用状态
function App() {
  const currentProject = useCurrentProject();
  const { setCurrentProject } = useAppStore();
  
  // ... 组件逻辑
}
```

### 5. 类型系统 (`src/types/`)

完整的 TypeScript 类型定义，与后端 Rust 结构体保持同步：

```typescript
export interface Project {
  id: UUID;
  name: string;
  description?: string;
  genealogy_count: number;
  total_person_count: number;
  // ... 其他字段
}
```

## 关键特性

### 1. 类型安全
- 完整的 TypeScript 类型定义
- 与后端数据结构保持同步
- 编译时错误检查

### 2. 数据管理
- React Query 提供智能缓存
- 自动重新获取和同步
- 乐观更新支持

### 3. 状态管理
- Zustand 提供简洁的状态管理
- 持久化关键状态到 localStorage
- 选择器优化性能

### 4. 错误处理
- 统一的错误处理机制
- 用户友好的错误信息
- 自动重试策略

### 5. 性能优化
- 查询缓存和去重
- 组件级别的选择器优化
- 懒加载和代码分割

## 使用指南

### 1. 创建新的功能模块

1. 在 `src/api/` 中添加 API 函数
2. 在 `src/types/` 中定义相关类型
3. 在 `src/hooks/` 中创建相应的 hooks
4. 在组件中使用 hooks

### 2. 添加新的状态

1. 在 `src/store/` 中扩展状态接口
2. 添加相应的 actions
3. 创建选择器 hooks

### 3. 处理表单

使用 react-hook-form + zod 进行表单处理：

```typescript
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const schema = z.object({
  name: z.string().min(1, '名称不能为空'),
  description: z.string().optional(),
});

function CreateProjectForm() {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
  });
  
  // ... 表单逻辑
}
```

## 开发最佳实践

1. **保持类型同步**: 确保前端类型与后端保持一致
2. **使用 hooks**: 通过自定义 hooks 封装业务逻辑
3. **错误边界**: 在组件层级添加错误边界
4. **测试优先**: 为关键功能编写测试
5. **性能监控**: 使用 React DevTools 监控性能

## 下一步计划

1. 添加完整的组件库
2. 实现路由和页面管理
3. 添加国际化支持
4. 实现主题系统
5. 添加更多高级功能（图表、导出等）

---

此架构为族谱应用提供了可扩展、类型安全、高性能的前端基础设施。