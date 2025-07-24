import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

type RelationshipType = 'PARENT' | 'CHILD' | 'SPOUSE' | 'SIBLING' | 'GRANDPARENT' | 'GRANDCHILD' | 'UNCLE_AUNT' | 'NEPHEW_NIECE' | 'COUSIN'

interface RelationshipFilters {
  page?: number
  limit?: number
  personId?: string
  relationshipType?: RelationshipType
}

export default async function relationshipsRoutes(fastify: FastifyInstance) {
  // 获取关系列表
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        page = 1,
        limit = 20,
        personId,
        relationshipType
      } = request.query as RelationshipFilters

      const skip = (page - 1) * limit
      
      const where: any = {}
      
      if (personId) {
        where.OR = [
          { person1Id: personId },
          { person2Id: personId }
        ]
      }
      
      if (relationshipType) {
        where.relationshipType = relationshipType
      }

      const [relationships, total] = await Promise.all([
        prisma.relationship.findMany({
          where,
          skip,
          take: limit,
          include: {
            person1: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                gender: true,
                birthDate: true,
                avatar: true
              }
            },
            person2: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                gender: true,
                birthDate: true,
                avatar: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.relationship.count({ where })
      ])

      const totalPages = Math.ceil(total / limit)

      return reply.success({
        data: relationships,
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

  // 创建新关系
  fastify.post('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        person1Id,
        person2Id,
        relationshipType,
        startDate,
        endDate,
        notes
      } = request.body as any

      // 验证必填字段
      if (!person1Id || !person2Id || !relationshipType) {
        return reply.validationError('person1Id, person2Id, and relationshipType are required')
      }

      // 验证人员是否存在
      const [person1, person2] = await Promise.all([
        prisma.person.findUnique({ where: { id: person1Id } }),
        prisma.person.findUnique({ where: { id: person2Id } })
      ])

      if (!person1 || !person2) {
        return reply.error(ERROR_CODES.PERSON_001, 'One or both persons not found')
      }

      // 检查关系是否已存在
      const existingRelationship = await prisma.relationship.findFirst({
        where: {
          OR: [
            {
              person1Id,
              person2Id,
              relationshipType
            },
            {
              person1Id: person2Id,
              person2Id: person1Id,
              relationshipType: getInverseRelationship(relationshipType)
            }
          ]
        }
      })

      if (existingRelationship) {
        return reply.error(ERROR_CODES.RELATION_002, 'Relationship already exists')
      }

      const relationship = await prisma.relationship.create({
        data: {
          person1Id,
          person2Id,
          relationshipType,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          notes
        },
        include: {
          person1: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              birthDate: true,
              avatar: true
            }
          },
          person2: {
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

      // 如果需要，创建反向关系
      const inverseType = getInverseRelationship(relationshipType)
      if (inverseType && inverseType !== relationshipType) {
        await prisma.relationship.create({
          data: {
            person1Id: person2Id,
            person2Id: person1Id,
            relationshipType: inverseType,
            startDate: startDate ? new Date(startDate) : null,
            endDate: endDate ? new Date(endDate) : null,
            notes: notes ? `Inverse of: ${notes}` : 'Auto-generated inverse relationship'
          }
        })
      }

      return reply.created(relationship, 'Relationship created successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新关系信息
  fastify.put('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const data = request.body as any

      const existingRelationship = await prisma.relationship.findUnique({
        where: { id }
      })

      if (!existingRelationship) {
        return reply.error(ERROR_CODES.RELATION_001, 'Relationship not found')
      }

      const updateData: any = {}
      
      if (data.relationshipType !== undefined) updateData.relationshipType = data.relationshipType
      if (data.startDate !== undefined) updateData.startDate = data.startDate ? new Date(data.startDate) : null
      if (data.endDate !== undefined) updateData.endDate = data.endDate ? new Date(data.endDate) : null
      if (data.notes !== undefined) updateData.notes = data.notes

      const relationship = await prisma.relationship.update({
        where: { id },
        data: updateData,
        include: {
          person1: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              birthDate: true,
              avatar: true
            }
          },
          person2: {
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

      return reply.success(relationship, 'Relationship updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 删除关系
  fastify.delete('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const existingRelationship = await prisma.relationship.findUnique({
        where: { id }
      })

      if (!existingRelationship) {
        return reply.error(ERROR_CODES.RELATION_001, 'Relationship not found')
      }

      await prisma.relationship.delete({
        where: { id }
      })

      return reply.success(null, 'Relationship deleted successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}

// 辅助函数：获取反向关系类型
function getInverseRelationship(relationshipType: RelationshipType): RelationshipType | null {
  const inverseMap: Record<RelationshipType, RelationshipType | null> = {
    'PARENT': 'CHILD',
    'CHILD': 'PARENT',
    'SPOUSE': 'SPOUSE',
    'SIBLING': 'SIBLING',
    'GRANDPARENT': 'GRANDCHILD',
    'GRANDCHILD': 'GRANDPARENT',
    'UNCLE_AUNT': 'NEPHEW_NIECE',
    'NEPHEW_NIECE': 'UNCLE_AUNT',
    'COUSIN': 'COUSIN'
  }
  
  return inverseMap[relationshipType] || null
}