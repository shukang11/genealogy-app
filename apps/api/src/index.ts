import Fastify from 'fastify'
import { connectDatabase, disconnectDatabase } from './database'
import { authMiddleware } from './auth/auth.service'
import { responseHandler } from './utils/responseHandler'
import { errorHandler, notFoundHandler } from './utils/errorHandler'
import authRoutes from './auth/auth.routes'

const fastify = Fastify({
  logger: true
})

// 注册全局中间件
fastify.addHook('preHandler', responseHandler)
fastify.setErrorHandler(errorHandler)
fastify.setNotFoundHandler(notFoundHandler)

// 注册认证中间件
fastify.decorate('authMiddleware', authMiddleware)

// 注册路由
fastify.register(authRoutes, { prefix: '/api/v1/auth' })

// Health check
fastify.get('/', async (request, reply) => {
  return reply.success({ message: 'Genealogy API Server', version: '1.0.0' })
})

fastify.get('/health', async (request, reply) => {
  return reply.success({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  })
})

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('🛑 Received SIGINT, shutting down gracefully...')
  await disconnectDatabase()
  await fastify.close()
  process.exit(0)
})

// Start server
const start = async () => {
  try {
    await connectDatabase()
    await fastify.listen({ port: 3001, host: '0.0.0.0' })
    console.log('🚀 Server ready at http://localhost:3001')
  } catch (err) {
    fastify.log.error(err)
    await disconnectDatabase()
    process.exit(1)
  }
}

start()