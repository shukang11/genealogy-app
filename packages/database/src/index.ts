import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
})

// 连接数据库
export const connectDatabase = async () => {
  try {
    await prisma.$connect()
    console.log('✅ Database connected successfully')
  } catch (error) {
    console.error('❌ Database connection failed:', error)
    process.exit(1)
  }
}

// 断开数据库连接
export const disconnectDatabase = async () => {
  await prisma.$disconnect()
  console.log('Database disconnected')
}

// 导出所有Prisma相关内容
export * from '@prisma/client'