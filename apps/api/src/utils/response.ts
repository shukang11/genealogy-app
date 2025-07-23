// 通用响应类型定义
export interface ApiResponse<T = any> {
  data?: T;
  context: ResponseContext;
}

export interface ResponseContext {
  success: boolean;
  code: string;
  message: string;
  extra?: any;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface PaginatedResponse<T> {
  data: PaginatedData<T>;
  context: ResponseContext;
}

// 响应构建器类
export class ResponseBuilder {
  /**
   * 构建成功响应
   */
  static success<T>(data: T, message: string = 'Success', extra?: any): ApiResponse<T> {
    return {
      data,
      context: {
        success: true,
        code: SUCCESS_CODES.SUCCESS,
        message,
        extra
      }
    };
  }

  /**
   * 构建分页成功响应
   */
  static successPaginated<T>(
    items: T[],
    page: number,
    limit: number,
    total: number,
    message: string = 'Success',
    extra?: any
  ): PaginatedResponse<T> {
    const totalPages = Math.ceil(total / limit);
    
    return {
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      },
      context: {
        success: true,
        code: SUCCESS_CODES.SUCCESS,
        message,
        extra
      }
    };
  }

  /**
   * 构建错误响应
   */
  static error(code: string, message: string, extra?: any): ApiResponse {
    return {
      context: {
        success: false,
        code,
        message,
        extra
      }
    };
  }

  /**
   * 构建验证错误响应
   */
  static validationError(message: string, extra?: any): ApiResponse {
    return this.error(ERROR_CODES.VALID_001, message, extra);
  }

  /**
   * 构建未授权响应
   */
  static unauthorized(message: string = 'Unauthorized access', extra?: any): ApiResponse {
    return this.error(ERROR_CODES.AUTH_001, message, extra);
  }

  /**
   * 构建权限不足响应
   */
  static forbidden(message: string = 'Insufficient permissions', extra?: any): ApiResponse {
    return this.error(ERROR_CODES.AUTH_002, message, extra);
  }

  /**
   * 构建资源未找到响应
   */
  static notFound(resource: string = 'Resource', extra?: any): ApiResponse {
    return this.error(ERROR_CODES.NOT_FOUND, `${resource} not found`, extra);
  }

  /**
   * 构建冲突响应
   */
  static conflict(message: string, extra?: any): ApiResponse {
    return this.error(ERROR_CODES.CONFLICT, message, extra);
  }

  /**
   * 构建服务器内部错误响应
   */
  static internalError(message: string = 'Internal server error', extra?: any): ApiResponse {
    return this.error(ERROR_CODES.SERVER_001, message, extra);
  }

  /**
   * 构建创建成功响应
   */
  static created<T>(data: T, message: string = 'Created successfully', extra?: any): ApiResponse<T> {
    return {
      data,
      context: {
        success: true,
        code: SUCCESS_CODES.CREATED,
        message,
        extra
      }
    };
  }

  /**
   * 构建更新成功响应
   */
  static updated<T>(data: T, message: string = 'Updated successfully', extra?: any): ApiResponse<T> {
    return {
      data,
      context: {
        success: true,
        code: SUCCESS_CODES.UPDATED,
        message,
        extra
      }
    };
  }

  /**
   * 构建删除成功响应
   */
  static deleted(message: string = 'Deleted successfully', extra?: any): ApiResponse {
    return {
      context: {
        success: true,
        code: SUCCESS_CODES.DELETED,
        message,
        extra
      }
    };
  }
}

// 成功代码常量
export const SUCCESS_CODES = {
  SUCCESS: 'SUCCESS',
  CREATED: 'CREATED',
  UPDATED: 'UPDATED',
  DELETED: 'DELETED',
} as const;

// 错误代码常量
export const ERROR_CODES = {
  // 认证相关
  AUTH_001: 'AUTH_001', // 未授权访问
  AUTH_002: 'AUTH_002', // 权限不足
  
  // 用户相关
  USER_001: 'USER_001', // 用户不存在
  USER_002: 'USER_002', // 用户名或邮箱已存在
  
  // 人员相关
  PERSON_001: 'PERSON_001', // 人员不存在
  PERSON_002: 'PERSON_002', // 人员数据无效
  
  // 家庭相关
  FAMILY_001: 'FAMILY_001', // 家庭不存在
  
  // 关系相关
  RELATION_001: 'RELATION_001', // 关系不存在
  RELATION_002: 'RELATION_002', // 关系已存在
  
  // 事件相关
  EVENT_001: 'EVENT_001', // 事件不存在
  
  // 媒体相关
  MEDIA_001: 'MEDIA_001', // 媒体文件不存在
  MEDIA_002: 'MEDIA_002', // 文件大小超出限制
  MEDIA_003: 'MEDIA_003', // 不支持的文件类型
  
  // 验证相关
  VALID_001: 'VALID_001', // 请求参数验证失败
  
  // 服务器相关
  SERVER_001: 'SERVER_001', // 服务器内部错误
  
  // 通用
  NOT_FOUND: 'NOT_FOUND', // 资源未找到
  CONFLICT: 'CONFLICT', // 冲突
} as const;

// HTTP状态码映射
export const getHttpStatusCode = (code: string): number => {
  const statusMap: Record<string, number> = {
    // 成功状态码
    [SUCCESS_CODES.SUCCESS]: 200,
    [SUCCESS_CODES.CREATED]: 201,
    [SUCCESS_CODES.UPDATED]: 200,
    [SUCCESS_CODES.DELETED]: 200,
    
    // 错误状态码
    [ERROR_CODES.AUTH_001]: 401,
    [ERROR_CODES.AUTH_002]: 403,
    [ERROR_CODES.USER_001]: 404,
    [ERROR_CODES.USER_002]: 409,
    [ERROR_CODES.PERSON_001]: 404,
    [ERROR_CODES.PERSON_002]: 400,
    [ERROR_CODES.FAMILY_001]: 404,
    [ERROR_CODES.RELATION_001]: 404,
    [ERROR_CODES.RELATION_002]: 409,
    [ERROR_CODES.EVENT_001]: 404,
    [ERROR_CODES.MEDIA_001]: 404,
    [ERROR_CODES.MEDIA_002]: 413,
    [ERROR_CODES.MEDIA_003]: 415,
    [ERROR_CODES.VALID_001]: 400,
    [ERROR_CODES.SERVER_001]: 500,
    [ERROR_CODES.NOT_FOUND]: 404,
    [ERROR_CODES.CONFLICT]: 409,
  };
  
  return statusMap[code] || 500;
};