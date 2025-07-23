import { FastifyRequest, FastifyReply } from 'fastify'
import { ResponseBuilder, getHttpStatusCode } from './response'

/**
 * 响应处理中间件
 * 统一处理API响应格式和错误状态码
 */
export const responseHandler = (request: FastifyRequest, reply: FastifyReply, done: () => void) => {
  // 扩展reply对象，添加便捷的响应方法
  reply.success = function<T>(data: T, message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('SUCCESS')
    return this.code(statusCode).send(ResponseBuilder.success(data, message, extra))
  }

  reply.created = function<T>(data: T, message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('CREATED')
    return this.code(statusCode).send(ResponseBuilder.created(data, message, extra))
  }

  reply.updated = function<T>(data: T, message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('UPDATED')
    return this.code(statusCode).send(ResponseBuilder.updated(data, message, extra))
  }

  reply.deleted = function(message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('DELETED')
    return this.code(statusCode).send(ResponseBuilder.deleted(message, extra))
  }

  reply.successPaginated = function<T>(items: T[], page: number, limit: number, total: number, message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('SUCCESS')
    return this.code(statusCode).send(ResponseBuilder.successPaginated(items, page, limit, total, message, extra))
  }

  reply.error = function(code: string, message: string, extra?: any) {
    const statusCode = getHttpStatusCode(code)
    return this.code(statusCode).send(ResponseBuilder.error(code, message, extra))
  }

  reply.validationError = function(message: string, extra?: any) {
    const statusCode = getHttpStatusCode('VALID_001')
    return this.code(statusCode).send(ResponseBuilder.validationError(message, extra))
  }

  reply.unauthorized = function(message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('AUTH_001')
    return this.code(statusCode).send(ResponseBuilder.unauthorized(message, extra))
  }

  reply.forbidden = function(message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('AUTH_002')
    return this.code(statusCode).send(ResponseBuilder.forbidden(message, extra))
  }

  reply.notFound = function(resource?: string, extra?: any) {
    const statusCode = getHttpStatusCode('NOT_FOUND')
    return this.code(statusCode).send(ResponseBuilder.notFound(resource, extra))
  }

  reply.conflict = function(message: string, extra?: any) {
    const statusCode = getHttpStatusCode('CONFLICT')
    return this.code(statusCode).send(ResponseBuilder.conflict(message, extra))
  }

  reply.internalError = function(message?: string, extra?: any) {
    const statusCode = getHttpStatusCode('SERVER_001')
    return this.code(statusCode).send(ResponseBuilder.internalError(message, extra))
  }

  done()
}

// 扩展FastifyReply接口类型
declare module 'fastify' {
  interface FastifyReply {
    success<T>(data: T, message?: string, extra?: any): FastifyReply
    created<T>(data: T, message?: string, extra?: any): FastifyReply
    updated<T>(data: T, message?: string, extra?: any): FastifyReply
    deleted(message?: string, extra?: any): FastifyReply
    successPaginated<T>(items: T[], page: number, limit: number, total: number, message?: string, extra?: any): FastifyReply
    error(code: string, message: string, extra?: any): FastifyReply
    validationError(message: string, extra?: any): FastifyReply
    unauthorized(message?: string, extra?: any): FastifyReply
    forbidden(message?: string, extra?: any): FastifyReply
    notFound(resource?: string, extra?: any): FastifyReply
    conflict(message: string, extra?: any): FastifyReply
    internalError(message?: string, extra?: any): FastifyReply
  }
}