import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'

type SearchType = 'person' | 'family' | 'event'

interface SearchQuery {
  q: string
  type?: SearchType
  limit?: number
}

interface SuggestionQuery {
  q: string
  limit?: number
}

export default async function searchRoutes(fastify: FastifyInstance) {
  // 全局搜索
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        q: query,
        type,
        limit = 20
      } = request.query as SearchQuery

      if (!query || query.trim().length === 0) {
        return reply.validationError('Search query is required')
      }

      const searchTerm = query.trim()
      const results: any = {
        persons: [],
        families: [],
        events: [],
        total: 0
      }

      // 搜索人员
      if (!type || type === 'person') {
        const persons = await prisma.person.findMany({
          where: {
            OR: [
              { firstName: { contains: searchTerm, mode: 'insensitive' } },
              { lastName: { contains: searchTerm, mode: 'insensitive' } },
              { middleName: { contains: searchTerm, mode: 'insensitive' } },
              { birthPlace: { contains: searchTerm, mode: 'insensitive' } },
              { occupation: { contains: searchTerm, mode: 'insensitive' } },
              { biography: { contains: searchTerm, mode: 'insensitive' } }
            ]
          },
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
            isLiving: true
          },
          take: limit,
          orderBy: [
            { firstName: 'asc' },
            { lastName: 'asc' }
          ]
        })
        
        results.persons = persons
        results.total += persons.length
      }

      // 搜索家庭
      if (!type || type === 'family') {
        const families = await prisma.family.findMany({
          where: {
            OR: [
              { familyName: { contains: searchTerm, mode: 'insensitive' } },
              { description: { contains: searchTerm, mode: 'insensitive' } },
              { origin: { contains: searchTerm, mode: 'insensitive' } },
              { motto: { contains: searchTerm, mode: 'insensitive' } }
            ]
          },
          select: {
            id: true,
            familyName: true,
            description: true,
            foundedDate: true,
            origin: true,
            motto: true,
            _count: {
              select: {
                members: true
              }
            }
          },
          take: limit,
          orderBy: { familyName: 'asc' }
        })

        const familiesWithCount = families.map(family => ({
          ...family,
          totalMembers: family._count.members,
          _count: undefined
        }))
        
        results.families = familiesWithCount
        results.total += families.length
      }

      // 搜索事件
      if (!type || type === 'event') {
        const events = await prisma.event.findMany({
          where: {
            OR: [
              { title: { contains: searchTerm, mode: 'insensitive' } },
              { description: { contains: searchTerm, mode: 'insensitive' } },
              { location: { contains: searchTerm, mode: 'insensitive' } },
              { source: { contains: searchTerm, mode: 'insensitive' } }
            ]
          },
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
          take: limit,
          orderBy: { eventDate: 'desc' }
        })
        
        results.events = events
        results.total += events.length
      }

      return reply.success(results)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 搜索建议
  fastify.get('/suggestions', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        q: query,
        limit = 10
      } = request.query as SuggestionQuery

      if (!query || query.trim().length < 2) {
        return reply.success({ suggestions: [] })
      }

      const searchTerm = query.trim()
      const suggestions = new Set<string>()

      // 从人员名称中获取建议
      const persons = await prisma.person.findMany({
        where: {
          OR: [
            { firstName: { contains: searchTerm, mode: 'insensitive' } },
            { lastName: { contains: searchTerm, mode: 'insensitive' } }
          ]
        },
        select: {
          firstName: true,
          lastName: true
        },
        take: limit
      })

      persons.forEach(person => {
        const fullName = `${person.firstName} ${person.lastName}`.trim()
        if (fullName.toLowerCase().includes(searchTerm.toLowerCase())) {
          suggestions.add(fullName)
        }
        if (person.firstName.toLowerCase().includes(searchTerm.toLowerCase())) {
          suggestions.add(person.firstName)
        }
        if (person.lastName.toLowerCase().includes(searchTerm.toLowerCase())) {
          suggestions.add(person.lastName)
        }
      })

      // 从家庭名称中获取建议
      const families = await prisma.family.findMany({
        where: {
          familyName: { contains: searchTerm, mode: 'insensitive' }
        },
        select: {
          familyName: true
        },
        take: limit
      })

      families.forEach(family => {
        if (family.familyName.toLowerCase().includes(searchTerm.toLowerCase())) {
          suggestions.add(family.familyName)
        }
      })

      // 从事件标题中获取建议
      const events = await prisma.event.findMany({
        where: {
          title: { contains: searchTerm, mode: 'insensitive' }
        },
        select: {
          title: true
        },
        take: limit
      })

      events.forEach(event => {
        if (event.title.toLowerCase().includes(searchTerm.toLowerCase())) {
          suggestions.add(event.title)
        }
      })

      // 转换为数组并限制数量
      const suggestionArray = Array.from(suggestions).slice(0, limit)

      return reply.success({ suggestions: suggestionArray })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 高级搜索
  fastify.post('/advanced', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        personCriteria,
        familyCriteria,
        eventCriteria,
        limit = 50
      } = request.body as any

      const results: any = {
        persons: [],
        families: [],
        events: [],
        total: 0
      }

      // 高级人员搜索
      if (personCriteria) {
        const where: any = { AND: [] }

        if (personCriteria.name) {
          where.AND.push({
            OR: [
              { firstName: { contains: personCriteria.name, mode: 'insensitive' } },
              { lastName: { contains: personCriteria.name, mode: 'insensitive' } },
              { middleName: { contains: personCriteria.name, mode: 'insensitive' } }
            ]
          })
        }

        if (personCriteria.gender) {
          where.AND.push({ gender: personCriteria.gender })
        }

        if (personCriteria.isLiving !== undefined) {
          where.AND.push({ isLiving: personCriteria.isLiving })
        }

        if (personCriteria.birthDateFrom || personCriteria.birthDateTo) {
          const birthDateWhere: any = {}
          if (personCriteria.birthDateFrom) {
            birthDateWhere.gte = new Date(personCriteria.birthDateFrom)
          }
          if (personCriteria.birthDateTo) {
            birthDateWhere.lte = new Date(personCriteria.birthDateTo)
          }
          where.AND.push({ birthDate: birthDateWhere })
        }

        if (personCriteria.birthPlace) {
          where.AND.push({
            birthPlace: { contains: personCriteria.birthPlace, mode: 'insensitive' }
          })
        }

        if (personCriteria.occupation) {
          where.AND.push({
            occupation: { contains: personCriteria.occupation, mode: 'insensitive' }
          })
        }

        if (where.AND.length > 0) {
          const persons = await prisma.person.findMany({
            where,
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
              isLiving: true
            },
            take: limit,
            orderBy: [
              { firstName: 'asc' },
              { lastName: 'asc' }
            ]
          })

          results.persons = persons
          results.total += persons.length
        }
      }

      // 高级家庭搜索
      if (familyCriteria) {
        const where: any = { AND: [] }

        if (familyCriteria.familyName) {
          where.AND.push({
            familyName: { contains: familyCriteria.familyName, mode: 'insensitive' }
          })
        }

        if (familyCriteria.origin) {
          where.AND.push({
            origin: { contains: familyCriteria.origin, mode: 'insensitive' }
          })
        }

        if (familyCriteria.foundedDateFrom || familyCriteria.foundedDateTo) {
          const foundedDateWhere: any = {}
          if (familyCriteria.foundedDateFrom) {
            foundedDateWhere.gte = new Date(familyCriteria.foundedDateFrom)
          }
          if (familyCriteria.foundedDateTo) {
            foundedDateWhere.lte = new Date(familyCriteria.foundedDateTo)
          }
          where.AND.push({ foundedDate: foundedDateWhere })
        }

        if (where.AND.length > 0) {
          const families = await prisma.family.findMany({
            where,
            select: {
              id: true,
              familyName: true,
              description: true,
              foundedDate: true,
              origin: true,
              motto: true,
              _count: {
                select: {
                  members: true
                }
              }
            },
            take: limit,
            orderBy: { familyName: 'asc' }
          })

          const familiesWithCount = families.map(family => ({
            ...family,
            totalMembers: family._count.members,
            _count: undefined
          }))

          results.families = familiesWithCount
          results.total += families.length
        }
      }

      // 高级事件搜索
      if (eventCriteria) {
        const where: any = { AND: [] }

        if (eventCriteria.title) {
          where.AND.push({
            title: { contains: eventCriteria.title, mode: 'insensitive' }
          })
        }

        if (eventCriteria.eventType) {
          where.AND.push({ eventType: eventCriteria.eventType })
        }

        if (eventCriteria.location) {
          where.AND.push({
            location: { contains: eventCriteria.location, mode: 'insensitive' }
          })
        }

        if (eventCriteria.eventDateFrom || eventCriteria.eventDateTo) {
          const eventDateWhere: any = {}
          if (eventCriteria.eventDateFrom) {
            eventDateWhere.gte = new Date(eventCriteria.eventDateFrom)
          }
          if (eventCriteria.eventDateTo) {
            eventDateWhere.lte = new Date(eventCriteria.eventDateTo)
          }
          where.AND.push({ eventDate: eventDateWhere })
        }

        if (where.AND.length > 0) {
          const events = await prisma.event.findMany({
            where,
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
            take: limit,
            orderBy: { eventDate: 'desc' }
          })

          results.events = events
          results.total += events.length
        }
      }

      return reply.success(results)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}