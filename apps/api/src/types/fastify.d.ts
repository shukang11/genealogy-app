import type { FastifyRequest, FastifyReply, FastifyBaseLogger } from 'fastify'

declare module 'fastify' {
  interface FastifyInstance {
    authMiddleware: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
    log: FastifyBaseLogger
    get: (path: string, opts: any, handler: (request: FastifyRequest, reply: FastifyReply) => Promise<any>) => void
    post: (path: string, opts: any, handler: (request: FastifyRequest, reply: FastifyReply) => Promise<any>) => void
    put: (path: string, opts: any, handler: (request: FastifyRequest, reply: FastifyReply) => Promise<any>) => void
    delete: (path: string, opts: any, handler: (request: FastifyRequest, reply: FastifyReply) => Promise<any>) => void
  }

  interface FastifyRequest {
    user?: {
      id: string
      username: string
      email: string
      role: string
    }
  }
}