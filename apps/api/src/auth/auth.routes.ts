import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { hashPassword, comparePassword, generateToken } from './auth.service'
import { ERROR_CODES } from '../utils/response'

export default async function authRoutes(fastify: FastifyInstance) {
  // 用户注册
  fastify.post('/register', {}, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { username, email, password, firstName, lastName } = request.body as any

      // 验证必填字段
      if (!username || !email || !password || !firstName || !lastName) {
        return reply.validationError('Missing required fields')
      }

      // 检查用户名或邮箱是否已存在
      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [
            { username },
            { email }
          ]
        }
      })

      if (existingUser) {
        return reply.error(ERROR_CODES.USER_002, 'Username or email already exists')
      }

      // 创建用户
      const passwordHash = await hashPassword(password)
      const user = await prisma.user.create({
        data: {
          username,
          email,
          passwordHash,
          firstName,
          lastName,
          role: 'VIEWER'
        },
        select: {
          id: true,
          username: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          createdAt: true
        }
      })

      const token = generateToken({
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      })

      return reply.created({ user, token }, 'User registered successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 用户登录
  fastify.post('/login', {}, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { email, password } = request.body as any

      if (!email || !password) {
        return reply.validationError('Email and password are required')
      }

      // 查找用户
      const user = await prisma.user.findUnique({
        where: { email }
      })

      if (!user) {
        return reply.unauthorized('Invalid credentials')
      }

      // 验证密码
      const isValidPassword = await comparePassword(password, user.passwordHash)
      if (!isValidPassword) {
        return reply.unauthorized('Invalid credentials')
      }

      // 更新最后登录时间
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      })

      const token = generateToken({
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      })

      const userResponse = {
        id: user.id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        isActive: user.isActive,
        lastLoginAt: new Date(),
        createdAt: user.createdAt
      }

      return reply.success({ user: userResponse, token }, 'Login successful')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取当前用户信息
  fastify.get('/me', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: request.user!.id },
        select: {
          id: true,
          username: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              avatar: true
            }
          }
        }
      })

      if (!user) {
        return reply.error(ERROR_CODES.USER_001, 'User not found')
      }

      return reply.success(user)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 登出
  fastify.post('/logout', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.success(null, 'Successfully logged out')
  })
}