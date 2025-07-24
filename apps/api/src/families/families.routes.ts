import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

interface FamilyFilters {
  page?: number
  limit?: number
  search?: string
}

type MemberRole = 'HEAD' | 'MEMBER' | 'GUEST'

export default async function familiesRoutes(fastify: FastifyInstance) {
  // 获取家庭列表
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        page = 1,
        limit = 20,
        search
      } = request.query as FamilyFilters

      const skip = (page - 1) * limit
      
      const where: any = {}
      
      if (search) {
        where.OR = [
          { familyName: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } }
        ]
      }

      const [families, total] = await Promise.all([
        prisma.family.findMany({
          where,
          skip,
          take: limit,
          select: {
            id: true,
            familyName: true,
            description: true,
            foundedDate: true,
            origin: true,
            motto: true,
            privacy: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: {
                members: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.family.count({ where })
      ])

      const totalPages = Math.ceil(total / limit)

      // 转换数据格式
      const familiesWithCount = families.map(family => ({
        ...family,
        totalMembers: family._count.members,
        _count: undefined
      }))

      return reply.success({
        data: familiesWithCount,
        pagination: {
          page,
          limit,
          total,
          totalPages
        }
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取家庭详细信息
  fastify.get('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const family = await prisma.family.findUnique({
        where: { id },
        include: {
          members: {
            include: {
              person: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  gender: true,
                  birthDate: true,
                  deathDate: true,
                  avatar: true,
                  isLiving: true
                }
              }
            },
            orderBy: [
              { role: 'asc' }, // HEAD first, then MEMBER, then GUEST
              { joinedDate: 'asc' }
            ]
          },
          media: {
            take: 10,
            orderBy: { createdAt: 'desc' }
          }
        }
      })

      if (!family) {
        return reply.error(ERROR_CODES.FAMILY_001, 'Family not found')
      }

      return reply.success({
        ...family,
        totalMembers: family.members.length
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 创建新家庭
  fastify.post('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const data = request.body as any

      // 验证必填字段
      if (!data.familyName) {
        return reply.validationError('Family name is required')
      }

      const family = await prisma.family.create({
        data: {
          familyName: data.familyName,
          description: data.description,
          foundedDate: data.foundedDate ? new Date(data.foundedDate) : null,
          origin: data.origin,
          motto: data.motto,
          coatOfArms: data.coatOfArms,
          privacy: data.privacy || 'FAMILY'
        }
      })

      return reply.created(family, 'Family created successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新家庭信息
  fastify.put('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const data = request.body as any

      const existingFamily = await prisma.family.findUnique({
        where: { id }
      })

      if (!existingFamily) {
        return reply.error(ERROR_CODES.FAMILY_001, 'Family not found')
      }

      const updateData: any = {}
      
      if (data.familyName !== undefined) updateData.familyName = data.familyName
      if (data.description !== undefined) updateData.description = data.description
      if (data.foundedDate !== undefined) updateData.foundedDate = data.foundedDate ? new Date(data.foundedDate) : null
      if (data.origin !== undefined) updateData.origin = data.origin
      if (data.motto !== undefined) updateData.motto = data.motto
      if (data.coatOfArms !== undefined) updateData.coatOfArms = data.coatOfArms
      if (data.privacy !== undefined) updateData.privacy = data.privacy

      const family = await prisma.family.update({
        where: { id },
        data: updateData
      })

      return reply.success(family, 'Family updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 删除家庭
  fastify.delete('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const existingFamily = await prisma.family.findUnique({
        where: { id }
      })

      if (!existingFamily) {
        return reply.error(ERROR_CODES.FAMILY_001, 'Family not found')
      }

      await prisma.family.delete({
        where: { id }
      })

      return reply.success(null, 'Family deleted successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 添加家庭成员
  fastify.post('/:id/members', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id: familyId } = request.params as { id: string }
      const {
        personId,
        role = 'MEMBER',
        joinedDate,
        notes
      } = request.body as {
        personId: string
        role?: MemberRole
        joinedDate?: string
        notes?: string
      }

      // 验证必填字段
      if (!personId) {
        return reply.validationError('Person ID is required')
      }

      // 检查家庭是否存在
      const family = await prisma.family.findUnique({
        where: { id: familyId }
      })

      if (!family) {
        return reply.error(ERROR_CODES.FAMILY_001, 'Family not found')
      }

      // 检查人员是否存在
      const person = await prisma.person.findUnique({
        where: { id: personId }
      })

      if (!person) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      // 检查是否已经是成员
      const existingMembership = await prisma.familyMember.findUnique({
        where: {
          familyId_personId: {
            familyId,
            personId
          }
        }
      })

      if (existingMembership) {
        return reply.error(ERROR_CODES.RELATION_002, 'Person is already a family member')
      }

      const familyMember = await prisma.familyMember.create({
        data: {
          familyId,
          personId,
          role,
          joinedDate: joinedDate ? new Date(joinedDate) : null,
          notes
        },
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              birthDate: true,
              avatar: true
            }
          }
        }
      })

      return reply.created(familyMember, 'Family member added successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 移除家庭成员
  fastify.delete('/:familyId/members/:personId', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { familyId, personId } = request.params as { 
        familyId: string
        personId: string 
      }

      const existingMembership = await prisma.familyMember.findUnique({
        where: {
          familyId_personId: {
            familyId,
            personId
          }
        }
      })

      if (!existingMembership) {
        return reply.error(ERROR_CODES.RELATION_001, 'Family membership not found')
      }

      await prisma.familyMember.delete({
        where: {
          familyId_personId: {
            familyId,
            personId
          }
        }
      })

      return reply.success(null, 'Family member removed successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新家庭成员信息
  fastify.put('/:familyId/members/:personId', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { familyId, personId } = request.params as { 
        familyId: string
        personId: string 
      }
      const data = request.body as any

      const existingMembership = await prisma.familyMember.findUnique({
        where: {
          familyId_personId: {
            familyId,
            personId
          }
        }
      })

      if (!existingMembership) {
        return reply.error(ERROR_CODES.RELATION_001, 'Family membership not found')
      }

      const updateData: any = {}
      
      if (data.role !== undefined) updateData.role = data.role
      if (data.joinedDate !== undefined) updateData.joinedDate = data.joinedDate ? new Date(data.joinedDate) : null
      if (data.notes !== undefined) updateData.notes = data.notes

      const familyMember = await prisma.familyMember.update({
        where: {
          familyId_personId: {
            familyId,
            personId
          }
        },
        data: updateData,
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              birthDate: true,
              avatar: true
            }
          }
        }
      })

      return reply.success(familyMember, 'Family member updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}