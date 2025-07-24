import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

interface PersonFilters {
  page?: number
  limit?: number
  search?: string
  familyId?: string
  isLiving?: boolean
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN'
}

interface FamilyTreeNode {
  person: any
  relationships: {
    spouses: any[]
    children: any[]
    parents: any[]
  }
  generation: number
}

export default async function personsRoutes(fastify: FastifyInstance) {
  // 获取人员列表
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        page = 1,
        limit = 20,
        search,
        familyId,
        isLiving,
        gender
      } = request.query as PersonFilters

      const skip = (page - 1) * limit
      
      const where: any = {}
      
      if (search) {
        where.OR = [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { middleName: { contains: search, mode: 'insensitive' } }
        ]
      }
      
      if (familyId) {
        where.familyMemberships = {
          some: { familyId }
        }
      }
      
      if (typeof isLiving === 'boolean') {
        where.isLiving = isLiving
      }
      
      if (gender) {
        where.gender = gender
      }

      const [persons, total] = await Promise.all([
        prisma.person.findMany({
          where,
          skip,
          take: limit,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
            gender: true,
            birthDate: true,
            deathDate: true,
            birthPlace: true,
            occupation: true,
            avatar: true,
            isLiving: true,
            privacy: true,
            createdAt: true,
            updatedAt: true
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.person.count({ where })
      ])

      const totalPages = Math.ceil(total / limit)

      return reply.success({
        data: persons,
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

  // 获取特定人员详细信息
  fastify.get('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const person = await prisma.person.findUnique({
        where: { id },
        include: {
          person1Relations: {
            include: {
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
          },
          person2Relations: {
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
              }
            }
          },
          events: {
            orderBy: { eventDate: 'asc' }
          },
          media: {
            where: { mediaType: 'PHOTO' },
            take: 10,
            orderBy: { createdAt: 'desc' }
          },
          familyMemberships: {
            include: {
              family: {
                select: {
                  id: true,
                  familyName: true,
                  description: true
                }
              }
            }
          }
        }
      })

      if (!person) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      // 合并关系数据
      const relationships = [
        ...person.person1Relations,
        ...person.person2Relations
      ]

      const families = person.familyMemberships.map(fm => fm.family)

      return reply.success({
        ...person,
        relationships,
        families,
        person1Relations: undefined,
        person2Relations: undefined,
        familyMemberships: undefined
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 创建新人员
  fastify.post('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const data = request.body as any

      // 验证必填字段
      if (!data.firstName || !data.lastName) {
        return reply.validationError('First name and last name are required')
      }

      const person = await prisma.person.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          middleName: data.middleName,
          gender: data.gender || 'UNKNOWN',
          birthDate: data.birthDate ? new Date(data.birthDate) : null,
          deathDate: data.deathDate ? new Date(data.deathDate) : null,
          birthPlace: data.birthPlace,
          deathPlace: data.deathPlace,
          occupation: data.occupation,
          biography: data.biography,
          avatar: data.avatar,
          isLiving: data.isLiving ?? true,
          privacy: data.privacy || 'FAMILY'
        }
      })

      return reply.created(person, 'Person created successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新人员信息
  fastify.put('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const data = request.body as any

      const existingPerson = await prisma.person.findUnique({
        where: { id }
      })

      if (!existingPerson) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      const updateData: any = {}
      
      if (data.firstName !== undefined) updateData.firstName = data.firstName
      if (data.lastName !== undefined) updateData.lastName = data.lastName
      if (data.middleName !== undefined) updateData.middleName = data.middleName
      if (data.gender !== undefined) updateData.gender = data.gender
      if (data.birthDate !== undefined) updateData.birthDate = data.birthDate ? new Date(data.birthDate) : null
      if (data.deathDate !== undefined) updateData.deathDate = data.deathDate ? new Date(data.deathDate) : null
      if (data.birthPlace !== undefined) updateData.birthPlace = data.birthPlace
      if (data.deathPlace !== undefined) updateData.deathPlace = data.deathPlace
      if (data.occupation !== undefined) updateData.occupation = data.occupation
      if (data.biography !== undefined) updateData.biography = data.biography
      if (data.avatar !== undefined) updateData.avatar = data.avatar
      if (data.isLiving !== undefined) updateData.isLiving = data.isLiving
      if (data.privacy !== undefined) updateData.privacy = data.privacy

      const person = await prisma.person.update({
        where: { id },
        data: updateData
      })

      return reply.success(person, 'Person updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 删除人员
  fastify.delete('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const existingPerson = await prisma.person.findUnique({
        where: { id }
      })

      if (!existingPerson) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      await prisma.person.delete({
        where: { id }
      })

      return reply.success(null, 'Person deleted successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取人员的家族树
  fastify.get('/:id/family-tree', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const { 
        generations = 3, 
        direction = 'both' 
      } = request.query as { 
        generations?: number
        direction?: 'ancestors' | 'descendants' | 'both' 
      }

      const rootPerson = await prisma.person.findUnique({
        where: { id },
        include: {
          person1Relations: {
            include: {
              person2: true
            }
          },
          person2Relations: {
            include: {
              person1: true
            }
          }
        }
      })

      if (!rootPerson) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      // 构建家族树的递归函数
      const buildFamilyTree = async (personId: string, currentGeneration: number, maxGenerations: number, visited: Set<string>): Promise<FamilyTreeNode[]> => {
        if (currentGeneration > maxGenerations || visited.has(personId)) {
          return []
        }

        visited.add(personId)

        const person = await prisma.person.findUnique({
          where: { id: personId },
          include: {
            person1Relations: {
              include: { person2: true }
            },
            person2Relations: {
              include: { person1: true }
            }
          }
        })

        if (!person) return []

        // 提取关系
        const spouses: any[] = []
        const children: any[] = []
        const parents: any[] = []

        const allRelations = [...person.person1Relations, ...person.person2Relations]
        allRelations.forEach(rel => {
          const relatedPerson = rel.person1Id === personId 
            ? (rel as any).person2 
            : (rel as any).person1
          
          switch (rel.relationshipType) {
            case 'SPOUSE':
              spouses.push(relatedPerson)
              break
            case 'CHILD':
              if (rel.person1Id === personId) {
                children.push(relatedPerson)
              } else {
                parents.push(relatedPerson)
              }
              break
            case 'PARENT':
              if (rel.person1Id === personId) {
                parents.push(relatedPerson)
              } else {
                children.push(relatedPerson)
              }
              break
          }
        })

        const node: FamilyTreeNode = {
          person,
          relationships: { spouses, children, parents },
          generation: currentGeneration
        }

        return [node]
      }

      const tree = await buildFamilyTree(id, 0, generations, new Set())

      return reply.success({
        rootPerson,
        tree
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}