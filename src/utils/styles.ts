/**
 * 样式工具函数
 * 
 * 提供用于处理 Tailwind CSS 类名的实用工具
 */

import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * 合并和去重 Tailwind CSS 类名
 * 
 * @param inputs - 类名输入，支持字符串、对象、数组等
 * @returns 合并后的类名字符串
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * 根据条件返回不同的类名
 * 
 * @param condition - 条件表达式
 * @param truthyClasses - 条件为真时的类名
 * @param falsyClasses - 条件为假时的类名
 * @returns 对应的类名字符串
 */
export function conditionalClass(
  condition: boolean,
  truthyClasses: string,
  falsyClasses: string = ''
): string {
  return condition ? truthyClasses : falsyClasses;
}

/**
 * 生成人员头像的背景色
 * 
 * @param name - 人员姓名
 * @returns Tailwind 背景色类名
 */
export function getAvatarColor(name: string): string {
  const colors = [
    'bg-red-500',
    'bg-orange-500',
    'bg-amber-500',
    'bg-yellow-500',
    'bg-lime-500',
    'bg-green-500',
    'bg-emerald-500',
    'bg-teal-500',
    'bg-cyan-500',
    'bg-sky-500',
    'bg-blue-500',
    'bg-indigo-500',
    'bg-violet-500',
    'bg-purple-500',
    'bg-fuchsia-500',
    'bg-pink-500',
    'bg-rose-500',
  ];
  
  // 基于姓名生成稳定的颜色索引
  const hash = name.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);
  
  return colors[Math.abs(hash) % colors.length];
}

/**
 * 获取性别对应的颜色
 * 
 * @param gender - 性别 ('Male' | 'Female' | 'Unknown')
 * @returns Tailwind 颜色类名对象
 */
export function getGenderColor(gender: 'Male' | 'Female' | 'Unknown') {
  const colors = {
    Male: {
      bg: 'bg-blue-100',
      text: 'text-blue-800',
      border: 'border-blue-200',
    },
    Female: {
      bg: 'bg-pink-100',
      text: 'text-pink-800',
      border: 'border-pink-200',
    },
    Unknown: {
      bg: 'bg-gray-100',
      text: 'text-gray-800',
      border: 'border-gray-200',
    },
  };
  
  return colors[gender];
}

/**
 * 获取事件类型对应的颜色
 * 
 * @param eventType - 事件类型
 * @returns Tailwind 颜色类名对象
 */
export function getEventTypeColor(eventType: string) {
  const colors = {
    Birth: {
      bg: 'bg-green-100',
      text: 'text-green-800',
      border: 'border-green-200',
      icon: 'text-green-600',
    },
    Death: {
      bg: 'bg-gray-100',
      text: 'text-gray-800',
      border: 'border-gray-200',
      icon: 'text-gray-600',
    },
    Marriage: {
      bg: 'bg-red-100',
      text: 'text-red-800',
      border: 'border-red-200',
      icon: 'text-red-600',
    },
    Divorce: {
      bg: 'bg-orange-100',
      text: 'text-orange-800',
      border: 'border-orange-200',
      icon: 'text-orange-600',
    },
    Education: {
      bg: 'bg-blue-100',
      text: 'text-blue-800',
      border: 'border-blue-200',
      icon: 'text-blue-600',
    },
    Career: {
      bg: 'bg-purple-100',
      text: 'text-purple-800',
      border: 'border-purple-200',
      icon: 'text-purple-600',
    },
    Other: {
      bg: 'bg-gray-100',
      text: 'text-gray-800',
      border: 'border-gray-200',
      icon: 'text-gray-600',
    },
  };
  
  return colors[eventType as keyof typeof colors] || colors.Other;
}

/**
 * 获取关系类型对应的颜色
 * 
 * @param relationshipType - 关系类型
 * @returns Tailwind 颜色类名对象
 */
export function getRelationshipColor(relationshipType: string) {
  const colors = {
    Parent: {
      bg: 'bg-indigo-100',
      text: 'text-indigo-800',
      border: 'border-indigo-200',
    },
    Child: {
      bg: 'bg-green-100',
      text: 'text-green-800',
      border: 'border-green-200',
    },
    Spouse: {
      bg: 'bg-red-100',
      text: 'text-red-800',
      border: 'border-red-200',
    },
    Sibling: {
      bg: 'bg-yellow-100',
      text: 'text-yellow-800',
      border: 'border-yellow-200',
    },
    Other: {
      bg: 'bg-gray-100',
      text: 'text-gray-800',
      border: 'border-gray-200',
    },
  };
  
  return colors[relationshipType as keyof typeof colors] || colors.Other;
}

/**
 * 生成响应式网格类名
 * 
 * @param columns - 各断点的列数配置
 * @returns Tailwind 网格类名
 */
export function responsiveGrid(columns: {
  sm?: number;
  md?: number;
  lg?: number;
  xl?: number;
  '2xl'?: number;
}): string {
  const gridClasses = [];
  
  if (columns.sm) gridClasses.push(`sm:grid-cols-${columns.sm}`);
  if (columns.md) gridClasses.push(`md:grid-cols-${columns.md}`);
  if (columns.lg) gridClasses.push(`lg:grid-cols-${columns.lg}`);
  if (columns.xl) gridClasses.push(`xl:grid-cols-${columns.xl}`);
  if (columns['2xl']) gridClasses.push(`2xl:grid-cols-${columns['2xl']}`);
  
  return cn('grid', ...gridClasses);
}

/**
 * 生成加载状态的类名
 * 
 * @param isLoading - 是否正在加载
 * @returns 对应的类名
 */
export function loadingClass(isLoading: boolean): string {
  return cn(
    'transition-opacity duration-200',
    isLoading ? 'opacity-50 cursor-not-allowed' : 'opacity-100'
  );
}

/**
 * 生成状态指示器类名
 * 
 * @param status - 状态类型
 * @returns 状态指示器类名
 */
export function statusIndicator(status: 'success' | 'warning' | 'error' | 'info'): string {
  const indicators = {
    success: 'bg-green-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
  };
  
  return cn(
    'inline-block w-2 h-2 rounded-full',
    indicators[status]
  );
}