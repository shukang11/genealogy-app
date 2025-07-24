import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

export default async function statsRoutes(fastify: FastifyInstance) {
  // 获取总体统计信息
  fastify.get('/overview', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        totalPersons,
        totalFamilies,
        totalEvents,
        totalMedia,
        livingPersons,
        deceasedPersons,
        recentEvents
      ] = await Promise.all([
        prisma.person.count(),
        prisma.family.count(),
        prisma.event.count(),
        prisma.media.count(),
        prisma.person.count({ where: { isLiving: true } }),
        prisma.person.count({ where: { isLiving: false } }),
        prisma.event.findMany({
          take: 5,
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

      return reply.success({
        totalPersons,
        totalFamilies,
        totalEvents,
        totalMedia,
        livingPersons,
        deceasedPersons,
        recentEvents
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取家庭统计信息
  fastify.get('/family/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      // 验证家庭是否存在
      const family = await prisma.family.findUnique({
        where: { id }
      })

      if (!family) {
        return reply.error(ERROR_CODES.FAMILY_001, 'Family not found')
      }

      const [
        totalMembers,
        familyMembers,
        oldestMember,
        youngestMember
      ] = await Promise.all([
        prisma.familyMember.count({ where: { familyId: id } }),
        prisma.familyMember.findMany({
          where: { familyId: id },
          include: {
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                birthDate: true,
                deathDate: true,
                isLiving: true
              }
            }
          }
        }),
        prisma.person.findFirst({
          where: {
            familyMemberships: {
              some: { familyId: id }
            },
            birthDate: { not: null }
          },
          orderBy: { birthDate: 'asc' }
        }),
        prisma.person.findFirst({
          where: {
            familyMemberships: {
              some: { familyId: id }
            },
            birthDate: { not: null }
          },
          orderBy: { birthDate: 'desc' }
        })
      ])

      // 计算代数 - 简化版本，基于出生年份
      const membersByGeneration: { generation: number; count: number }[] = []
      const generationMap = new Map<number, number>()

      if (familyMembers.length > 0) {
        // 找到最早的出生年份作为基准
        const birthYears = familyMembers
          .map(member => member.person.birthDate ? new Date(member.person.birthDate).getFullYear() : null)
          .filter(year => year !== null) as number[]

        if (birthYears.length > 0) {
          const earliestYear = Math.min(...birthYears)
          const generationSpan = 25 // 假设每代25年

          familyMembers.forEach(member => {
            if (member.person.birthDate) {
              const birthYear = new Date(member.person.birthDate).getFullYear()
              const generation = Math.floor((birthYear - earliestYear) / generationSpan) + 1
              generationMap.set(generation, (generationMap.get(generation) || 0) + 1)
            }
          })

          // 转换为数组格式
          generationMap.forEach((count, generation) => {
            membersByGeneration.push({ generation, count })
          })

          membersByGeneration.sort((a, b) => a.generation - b.generation)
        }
      }

      const generations = membersByGeneration.length > 0 
        ? Math.max(...membersByGeneration.map(g => g.generation))
        : 1

      return reply.success({
        totalMembers,
        generations,
        oldestMember: oldestMember || null,
        youngestMember: youngestMember || null,
        membersByGeneration
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取人员统计信息
  fastify.get('/persons', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        genderStats,
        ageGroups,
        birthPlaceStats,
        occupationStats
      ] = await Promise.all([
        // 性别统计
        prisma.person.groupBy({
          by: ['gender'],
          _count: { id: true }
        }),
        // 年龄组统计（基于当前年份）
        prisma.person.findMany({
          where: {
            birthDate: { not: null },
            isLiving: true
          },
          select: { birthDate: true }
        }),
        // 出生地统计
        prisma.person.groupBy({
          by: ['birthPlace'],
          _count: { id: true },
          where: {
            birthPlace: { not: null }
          },
          orderBy: {
            _count: { id: 'desc' }
          },
          take: 10
        }),
        // 职业统计
        prisma.person.groupBy({
          by: ['occupation'],
          _count: { id: true },
          where: {
            occupation: { not: null }
          },
          orderBy: {
            _count: { id: 'desc' }
          },
          take: 10
        })
      ])

      // 处理年龄组数据
      const currentYear = new Date().getFullYear()
      const ageGroupCounts = {
        '0-18': 0,
        '19-30': 0,
        '31-50': 0,
        '51-70': 0,
        '71+': 0
      }

      ageGroups.forEach(person => {
        if (person.birthDate) {
          const age = currentYear - new Date(person.birthDate).getFullYear()
          if (age <= 18) ageGroupCounts['0-18']++
          else if (age <= 30) ageGroupCounts['19-30']++
          else if (age <= 50) ageGroupCounts['31-50']++
          else if (age <= 70) ageGroupCounts['51-70']++
          else ageGroupCounts['71+']++
        }
      })

      const genderDistribution = genderStats.map(stat => ({
        gender: stat.gender,
        count: stat._count.id
      }))

      const ageDistribution = Object.entries(ageGroupCounts).map(([ageGroup, count]) => ({
        ageGroup,
        count
      }))

      const topBirthPlaces = birthPlaceStats.map(stat => ({
        birthPlace: stat.birthPlace,
        count: stat._count.id
      }))

      const topOccupations = occupationStats.map(stat => ({
        occupation: stat.occupation,
        count: stat._count.id
      }))

      return reply.success({
        genderDistribution,
        ageDistribution,
        topBirthPlaces,
        topOccupations
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取关系统计信息
  fastify.get('/relationships', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        totalRelationships,
        relationshipTypes,
        mostConnectedPersons
      ] = await Promise.all([
        prisma.relationship.count(),
        prisma.relationship.groupBy({
          by: ['relationshipType'],
          _count: { id: true },
          orderBy: {
            _count: { id: 'desc' }
          }
        }),
        // 查找关系最多的人员
        prisma.person.findMany({
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
            _count: {
              select: {
                person1Relations: true,
                person2Relations: true
              }
            }
          },
          orderBy: {
            person1Relations: { _count: 'desc' }
          },
          take: 10
        })
      ])

      const relationshipTypeStats = relationshipTypes.map(stat => ({
        relationshipType: stat.relationshipType,
        count: stat._count.id
      }))

      const topConnectedPersons = mostConnectedPersons.map(person => ({
        id: person.id,
        firstName: person.firstName,
        lastName: person.lastName,
        avatar: person.avatar,
        relationshipCount: person._count.person1Relations + person._count.person2Relations
      })).sort((a, b) => b.relationshipCount - a.relationshipCount)

      return reply.success({
        totalRelationships,
        relationshipTypeStats,
        topConnectedPersons
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取事件统计信息
  fastify.get('/events', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        totalEvents,
        eventTypes,
        eventsByMonth,
        eventsByLocation
      ] = await Promise.all([
        prisma.event.count(),
        prisma.event.groupBy({
          by: ['eventType'],
          _count: { id: true },
          orderBy: {
            _count: { id: 'desc' }
          }
        }),
        // 按月份统计事件（最近12个月）
        prisma.event.findMany({
          where: {
            eventDate: {
              gte: new Date(new Date().setFullYear(new Date().getFullYear() - 1))
            }
          },
          select: { eventDate: true }
        }),
        // 按地点统计事件
        prisma.event.groupBy({
          by: ['location'],
          _count: { id: true },
          where: {
            location: { not: null }
          },
          orderBy: {
            _count: { id: 'desc' }
          },
          take: 10
        })
      ])

      const eventTypeStats = eventTypes.map(stat => ({
        eventType: stat.eventType,
        count: stat._count.id
      }))

      // 处理按月统计数据
      const monthlyStats: { [key: string]: number } = {}
      eventsByMonth.forEach(event => {
        if (event.eventDate) {
          const monthKey = new Date(event.eventDate).toISOString().substring(0, 7) // YYYY-MM
          monthlyStats[monthKey] = (monthlyStats[monthKey] || 0) + 1
        }
      })

      const eventsByMonthArray = Object.entries(monthlyStats)
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month))

      const topEventLocations = eventsByLocation.map(stat => ({
        location: stat.location,
        count: stat._count.id
      }))

      return reply.success({
        totalEvents,
        eventTypeStats,
        eventsByMonth: eventsByMonthArray,
        topEventLocations
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取活动统计信息（最近活动）
  fastify.get('/activity', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        recentPersons,
        recentEvents,
        recentMedia,
        recentFamilies
      ] = await Promise.all([
        prisma.person.findMany({
          take: 5,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatar: true,
            createdAt: true
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.event.findMany({
          take: 5,
          select: {
            id: true,
            title: true,
            eventType: true,
            eventDate: true,
            createdAt: true,
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.media.findMany({
          take: 5,
          select: {
            id: true,
            fileName: true,
            mediaType: true,
            createdAt: true,
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.family.findMany({
          take: 5,
          select: {
            id: true,
            familyName: true,
            createdAt: true
          },
          orderBy: { createdAt: 'desc' }
        })
      ])

      return reply.success({
        recentPersons,
        recentEvents,
        recentMedia,
        recentFamilies
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}