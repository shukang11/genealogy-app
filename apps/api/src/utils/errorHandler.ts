import { FastifyError, FastifyRequest, FastifyReply } from 'fastify'
import { ResponseBuilder, ERROR_CODES, getHttpStatusCode } from './response'

/**
 * 全局错误处理器
 */
export const errorHandler = (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
  request.log.error(error)

  // Fastify验证错误
  if (error.validation) {
    const statusCode = getHttpStatusCode(ERROR_CODES.VALID_001)
    return reply.code(statusCode).send(
      ResponseBuilder.validationError(
        'Request validation failed',
        { validation: error.validation }
      )
    )
  }

  // JWT错误
  if (error.message.includes('jwt') || error.message.includes('token')) {
    const statusCode = getHttpStatusCode(ERROR_CODES.AUTH_001)
    return reply.code(statusCode).send(
      ResponseBuilder.unauthorized('Invalid or expired token')
    )
  }

  // Prisma错误处理
  if (error.message.includes('Unique constraint')) {
    const statusCode = getHttpStatusCode(ERROR_CODES.CONFLICT)
    return reply.code(statusCode).send(
      ResponseBuilder.conflict('Resource already exists')
    )
  }

  if (error.message.includes('Record to update not found')) {
    const statusCode = getHttpStatusCode(ERROR_CODES.NOT_FOUND)
    return reply.code(statusCode).send(
      ResponseBuilder.notFound('Resource')
    )
  }

  // 默认服务器错误
  const statusCode = getHttpStatusCode(ERROR_CODES.SERVER_001)
  return reply.code(statusCode).send(
    ResponseBuilder.internalError(
      process.env.NODE_ENV === 'development' 
        ? error.message 
        : 'Internal server error',
      process.env.NODE_ENV === 'development' ? { stack: error.stack } : undefined
    )
  )
}

/**
 * 404处理器
 */
export const notFoundHandler = (request: FastifyRequest, reply: FastifyReply) => {
  const statusCode = getHttpStatusCode(ERROR_CODES.NOT_FOUND)
  return reply.code(statusCode).send(
    ResponseBuilder.notFound('Endpoint', { 
      method: request.method, 
      url: request.url 
    })
  )
}