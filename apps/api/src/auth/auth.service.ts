import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../database'
import { ERROR_CODES } from '../utils/response'

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'

export interface AuthUser {
  id: string
  username: string
  email: string
  role: string
}

export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, 12)
}

export const comparePassword = async (password: string, hash: string): Promise<boolean> => {
  return bcrypt.compare(password, hash)
}

export const generateToken = (user: AuthUser): string => {
  return jwt.sign(
    { 
      userId: user.id, 
      username: user.username, 
      email: user.email, 
      role: user.role 
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  )
}

export const verifyToken = (token: string): AuthUser | null => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any
    return {
      id: decoded.userId,
      username: decoded.username,
      email: decoded.email,
      role: decoded.role
    }
  } catch (error) {
    return null
  }
}

export const authMiddleware = async (request: any, reply: any) => {
  try {
    const authHeader = request.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.unauthorized('No token provided')
    }

    const token = authHeader.substring(7)
    const user = verifyToken(token)
    
    if (!user) {
      return reply.unauthorized('Invalid token')
    }

    request.user = user
  } catch (error) {
    return reply.unauthorized('Authentication failed')
  }
}