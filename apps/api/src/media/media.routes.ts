import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'
import * as fs from 'fs'
import * as path from 'path'
import { pipeline } from 'stream'
import { promisify } from 'util'

const pump = promisify(pipeline)

type MediaType = 'PHOTO' | 'DOCUMENT' | 'VIDEO' | 'AUDIO'
type PrivacyLevel = 'PUBLIC' | 'FAMILY' | 'PRIVATE'

interface MediaFilters {
  page?: number
  limit?: number
  personId?: string
  eventId?: string
  familyId?: string
  mediaType?: MediaType
}

// 确保上传目录存在
const UPLOAD_DIR = path.join(process.cwd(), 'uploads')
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

export default async function mediaRoutes(fastify: FastifyInstance) {
  // 获取媒体文件列表
  fastify.get('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const {
        page = 1,
        limit = 20,
        personId,
        eventId,
        familyId,
        mediaType
      } = request.query as MediaFilters

      const skip = (page - 1) * limit
      
      const where: any = {}
      
      if (personId) {
        where.personId = personId
      }
      
      if (eventId) {
        where.eventId = eventId
      }
      
      if (familyId) {
        where.familyId = familyId
      }
      
      if (mediaType) {
        where.mediaType = mediaType
      }

      const [media, total] = await Promise.all([
        prisma.media.findMany({
          where,
          skip,
          take: limit,
          include: {
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatar: true
              }
            },
            event: {
              select: {
                id: true,
                title: true,
                eventType: true,
                eventDate: true
              }
            },
            family: {
              select: {
                id: true,
                familyName: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.media.count({ where })
      ])

      const totalPages = Math.ceil(total / limit)

      return reply.success({
        data: media,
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

  // 获取媒体文件详细信息
  fastify.get('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const media = await prisma.media.findUnique({
        where: { id },
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              avatar: true
            }
          },
          event: {
            select: {
              id: true,
              title: true,
              eventType: true,
              eventDate: true
            }
          },
          family: {
            select: {
              id: true,
              familyName: true
            }
          }
        }
      })

      if (!media) {
        return reply.error(ERROR_CODES.MEDIA_001, 'Media file not found')
      }

      return reply.success(media)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 上传媒体文件
  fastify.post('/', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const data = await request.file()
      
      if (!data) {
        return reply.validationError('No file uploaded')
      }

      const { 
        personId, 
        eventId, 
        familyId, 
        title, 
        description, 
        captureDate,
        privacy = 'FAMILY'
      } = data.fields as any

      // 验证文件大小（10MB限制）
      const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
      if (data.file.bytesRead > MAX_FILE_SIZE) {
        return reply.error(ERROR_CODES.MEDIA_002, 'File size exceeds limit (10MB)')
      }

      // 验证文件类型
      const allowedTypes = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf', 'text/plain',
        'video/mp4', 'video/webm',
        'audio/mp3', 'audio/wav', 'audio/ogg'
      ]

      if (!allowedTypes.includes(data.mimetype)) {
        return reply.error(ERROR_CODES.MEDIA_003, 'Unsupported file type')
      }

      // 确定媒体类型
      let mediaType: MediaType = 'DOCUMENT'
      if (data.mimetype.startsWith('image/')) {
        mediaType = 'PHOTO'
      } else if (data.mimetype.startsWith('video/')) {
        mediaType = 'VIDEO'
      } else if (data.mimetype.startsWith('audio/')) {
        mediaType = 'AUDIO'
      }

      // 生成唯一文件名
      const fileExtension = path.extname(data.filename)
      const uniqueFilename = `${Date.now()}-${Math.random().toString(36).substring(2)}${fileExtension}`
      const filePath = path.join(UPLOAD_DIR, uniqueFilename)

      // 保存文件
      await pump(data.file, fs.createWriteStream(filePath))

      // 获取文件大小
      const stats = fs.statSync(filePath)

      const media = await prisma.media.create({
        data: {
          personId: personId?.value || null,
          eventId: eventId?.value || null,
          familyId: familyId?.value || null,
          fileName: data.filename,
          filePath: uniqueFilename, // 只存储文件名，不存储完整路径
          fileSize: stats.size,
          mimeType: data.mimetype,
          mediaType,
          title: title?.value || data.filename,
          description: description?.value || null,
          captureDate: captureDate?.value ? new Date(captureDate.value) : null,
          uploadedBy: request.user!.id,
          privacy: privacy?.value || 'FAMILY'
        },
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true
            }
          },
          event: {
            select: {
              id: true,
              title: true,
              eventType: true
            }
          },
          family: {
            select: {
              id: true,
              familyName: true
            }
          }
        }
      })

      return reply.created(media, 'Media file uploaded successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 更新媒体文件信息
  fastify.put('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }
      const data = request.body as any

      const existingMedia = await prisma.media.findUnique({
        where: { id }
      })

      if (!existingMedia) {
        return reply.error(ERROR_CODES.MEDIA_001, 'Media file not found')
      }

      const updateData: any = {}
      
      if (data.personId !== undefined) updateData.personId = data.personId
      if (data.eventId !== undefined) updateData.eventId = data.eventId
      if (data.familyId !== undefined) updateData.familyId = data.familyId
      if (data.title !== undefined) updateData.title = data.title
      if (data.description !== undefined) updateData.description = data.description
      if (data.captureDate !== undefined) updateData.captureDate = data.captureDate ? new Date(data.captureDate) : null
      if (data.privacy !== undefined) updateData.privacy = data.privacy

      const media = await prisma.media.update({
        where: { id },
        data: updateData,
        include: {
          person: {
            select: {
              id: true,
              firstName: true,
              lastName: true
            }
          },
          event: {
            select: {
              id: true,
              title: true,
              eventType: true
            }
          },
          family: {
            select: {
              id: true,
              familyName: true
            }
          }
        }
      })

      return reply.success(media, 'Media file updated successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 删除媒体文件
  fastify.delete('/:id', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const existingMedia = await prisma.media.findUnique({
        where: { id }
      })

      if (!existingMedia) {
        return reply.error(ERROR_CODES.MEDIA_001, 'Media file not found')
      }

      // 删除物理文件
      const filePath = path.join(UPLOAD_DIR, existingMedia.filePath)
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath)
        } catch (error) {
          fastify.log.warn(`Failed to delete file: ${filePath}`, error)
        }
      }

      // 删除数据库记录
      await prisma.media.delete({
        where: { id }
      })

      return reply.success(null, 'Media file deleted successfully')
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 下载媒体文件
  fastify.get('/:id/download', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string }

      const media = await prisma.media.findUnique({
        where: { id }
      })

      if (!media) {
        return reply.error(ERROR_CODES.MEDIA_001, 'Media file not found')
      }

      const filePath = path.join(UPLOAD_DIR, media.filePath)
      
      if (!fs.existsSync(filePath)) {
        return reply.error(ERROR_CODES.MEDIA_001, 'Physical file not found')
      }

      // 设置响应头
      reply.header('Content-Type', media.mimeType)
      reply.header('Content-Disposition', `attachment; filename=\"${encodeURIComponent(media.fileName)}\"`)
      reply.header('Content-Length', media.fileSize.toString())

      // 返回文件流
      const stream = fs.createReadStream(filePath)
      return reply.send(stream)
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })

  // 获取媒体文件统计信息
  fastify.get('/stats', {
    preHandler: [fastify.authMiddleware]
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const [
        totalMedia,
        mediaByType,
        totalSize,
        recentMedia
      ] = await Promise.all([
        prisma.media.count(),
        prisma.media.groupBy({
          by: ['mediaType'],
          _count: {
            id: true
          }
        }),
        prisma.media.aggregate({
          _sum: {
            fileSize: true
          }
        }),
        prisma.media.findMany({
          take: 10,
          include: {
            person: {
              select: {
                id: true,
                firstName: true,
                lastName: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        })
      ])

      const mediaTypeStats = mediaByType.map(stat => ({
        mediaType: stat.mediaType,
        count: stat._count.id
      }))

      return reply.success({
        totalMedia,
        mediaByType: mediaTypeStats,
        totalSize: totalSize._sum.fileSize || 0,
        recentMedia
      })
    } catch (error) {
      fastify.log.error(error)
      return reply.internalError()
    }
  })
}