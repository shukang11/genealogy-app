import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl text-center">登录</CardTitle>
        <CardDescription className="text-center">
          输入您的账户信息以访问族谱系统
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">邮箱</Label>
          <Input
            id="email"
            type="email"
            placeholder="输入您的邮箱地址"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">密码</Label>
          <Input
            id="password"
            type="password"
            placeholder="输入您的密码"
            required
          />
        </div>
        <Button className="w-full">
          登录
        </Button>
        <div className="text-center text-sm">
          <span className="text-muted-foreground">还没有账户？</span>
          <Button variant="link" className="p-0 ml-1">
            立即注册
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}