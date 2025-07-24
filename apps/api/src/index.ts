import Fastify from 'fastify'
import multipart from '@fastify/multipart'
import { connectDatabase, disconnectDatabase } from './database'
import { authMiddleware } from './auth/auth.service'
import { responseHandler } from './utils/responseHandler'
import { errorHandler, notFoundHandler } from './utils/errorHandler'
import authRoutes from './auth/auth.routes'
import personsRoutes from './persons/persons.routes'
import relationshipsRoutes from './relationships/relationships.routes'
import familiesRoutes from './families/families.routes'
import eventsRoutes from './events/events.routes'
import mediaRoutes from './media/media.routes'
import searchRoutes from './search/search.routes'
import statsRoutes from './stats/stats.routes'

const fastify = Fastify({
  logger: true
})

// 注册文件上传插件
fastify.register(multipart)

// 注册全局中间件
fastify.addHook('preHandler', responseHandler)
fastify.setErrorHandler(errorHandler)
fastify.setNotFoundHandler(notFoundHandler)

// 注册认证中间件
fastify.decorate('authMiddleware', authMiddleware)

// 注册路由
fastify.register(authRoutes, { prefix: '/api/v1/auth' })
fastify.register(personsRoutes, { prefix: '/api/v1/persons' })
fastify.register(relationshipsRoutes, { prefix: '/api/v1/relationships' })
fastify.register(familiesRoutes, { prefix: '/api/v1/families' })
fastify.register(eventsRoutes, { prefix: '/api/v1/events' })
fastify.register(mediaRoutes, { prefix: '/api/v1/media' })
fastify.register(searchRoutes, { prefix: '/api/v1/search' })
fastify.register(statsRoutes, { prefix: '/api/v1/stats' })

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