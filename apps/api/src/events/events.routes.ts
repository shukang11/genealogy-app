import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

type EventType = 'BIRTH' | 'DEATH' | 'MARRIAGE' | 'DIVORCE' | 'BAPTISM' | 'GRADUATION' | 'EMPLOYMENT' | 'MIGRATION' | 'MILITARY' | 'OTHER'
type CertaintyLevel = 'CERTAIN' | 'PROBABLE' | 'POSSIBLE'

interface EventFilters {
  page?: number
  limit?: number
  personId?: string
  eventType?: EventType
  startDate?: string
  endDate?: string
}

export default async function eventsRoutes(fastify: FastifyInstance) {
  // 获取事件列表
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        page = 1,
        limit = 20,
        personId,
        eventType,
        startDate,
        endDate
      } = request.query as EventFilters

      const skip = (page - 1) * limit
      
      const where: any = {}
      
      if (personId) {
        where.personId = personId
      }
      
      if (eventType) {
        where.eventType = eventType
      }
      
      if (startDate || endDate) {
        where.eventDate = {}
        if (startDate) {
          where.eventDate.gte = new Date(startDate)
        }
        if (endDate) {
          where.eventDate.lte = new Date(endDate)
        }
      }

      const [events, total] = await Promise.all([
        prisma.event.findMany({
          where,
          skip,
          take: limit,
          include: {
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                gender: true,
                avatar: true
              }
            },
            _count: {
              select: {
                media: true
              }
            }
          },
          orderBy: { eventDate: 'desc' }
        }),
        prisma.event.count({ where })
      ])

      const totalPages = Math.ceil(total / limit)

      // 转换数据格式
      const eventsWithCount = events.map(event => ({
        ...event,
        mediaCount: event._count.media,
        _count: undefined
      }))

      return reply.success({
        data: eventsWithCount,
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

  // 获取事件详细信息
  fastify.get('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const event = await prisma.event.findUnique({
        where: { id },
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
          },
          media: {
            orderBy: { createdAt: 'desc' }
          }
        }
      })

      if (!event) {
        return reply.error(ERROR_CODES.EVENT_001, 'Event not found')
      }

      return reply.success(event)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 创建新事件
  fastify.post('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const data = request.body as any

      // 验证必填字段
      if (!data.personId || !data.eventType || !data.title) {
        return reply.validationError('personId, eventType, and title are required')
      }

      // 验证人员是否存在
      const person = await prisma.person.findUnique({
        where: { id: data.personId }
      })

      if (!person) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      const event = await prisma.event.create({
        data: {
          personId: data.personId,
          eventType: data.eventType,
          title: data.title,
          description: data.description,
          eventDate: data.eventDate ? new Date(data.eventDate) : null,
          location: data.location,
          source: data.source,
          certainty: data.certainty || 'CERTAIN'
        },
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              avatar: true
            }
          }
        }
      })

      return reply.created(event, 'Event created successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新事件信息
  fastify.put('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const data = request.body as any

      const existingEvent = await prisma.event.findUnique({
        where: { id }
      })

      if (!existingEvent) {
        return reply.error(ERROR_CODES.EVENT_001, 'Event not found')
      }

      const updateData: any = {}
      
      if (data.eventType !== undefined) updateData.eventType = data.eventType
      if (data.title !== undefined) updateData.title = data.title
      if (data.description !== undefined) updateData.description = data.description
      if (data.eventDate !== undefined) updateData.eventDate = data.eventDate ? new Date(data.eventDate) : null
      if (data.location !== undefined) updateData.location = data.location
      if (data.source !== undefined) updateData.source = data.source
      if (data.certainty !== undefined) updateData.certainty = data.certainty

      const event = await prisma.event.update({
        where: { id },
        data: updateData,
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              gender: true,
              avatar: true
            }
          },
          media: {
            orderBy: { createdAt: 'desc' }
          }
        }
      })

      return reply.success(event, 'Event updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 删除事件
  fastify.delete('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const existingEvent = await prisma.event.findUnique({
        where: { id }
      })

      if (!existingEvent) {
        return reply.error(ERROR_CODES.EVENT_001, 'Event not found')
      }

      await prisma.event.delete({
        where: { id }
      })

      return reply.success(null, 'Event deleted successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取人员的事件时间线
  fastify.get('/person/:personId/timeline', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { personId } = request.params as { personId: string }

      // 验证人员是否存在
      const person = await prisma.person.findUnique({
        where: { id: personId }
      })

      if (!person) {
        return reply.error(ERROR_CODES.PERSON_001, 'Person not found')
      }

      const events = await prisma.event.findMany({
        where: { personId },
        include: {
          media: {
            take: 3,
            orderBy: { createdAt: 'desc' }
          }
        },
        orderBy: [
          { eventDate: 'asc' },
          { createdAt: 'asc' }
        ]
      })

      // 按年份分组
      const eventsByYear: Record<string, any[]> = {}
      
      events.forEach(event => {
        const year = event.eventDate 
          ? new Date(event.eventDate).getFullYear().toString()
          : 'Unknown'
        
        if (!eventsByYear[year]) {
          eventsByYear[year] = []
        }
        
        eventsByYear[year].push(event)
      })

      return reply.success({
        person: {
          id: person.id,
          firstName: person.firstName,
          lastName: person.lastName,
          birthDate: person.birthDate,
          deathDate: person.deathDate
        },
        timeline: eventsByYear,
        totalEvents: events.length
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取事件统计信息
  fastify.get('/stats', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        totalEvents,
        eventsByType,
        recentEvents
      ] = await Promise.all([
        prisma.event.count(),
        prisma.event.groupBy({
          by: ['eventType'],
          _count: {
            id: true
          }
        }),
        prisma.event.findMany({
          take: 10,
          include: {
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        })
      ])

      const eventTypeStats = eventsByType.map(stat => ({
        eventType: stat.eventType,
        count: stat._count.id
      }))

      return reply.success({
        totalEvents,
        eventsByType: eventTypeStats,
        recentEvents
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}