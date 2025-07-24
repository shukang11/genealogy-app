import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Search, Plus, Filter } from 'lucide-react'

const mockPeople = [
  {
    id: '1',
    name: '张三',
    gender: '男',
    birthDate: '1990-01-01',
    relationship: '父亲',
    status: '在世'
  },
  {
    id: '2',
    name: '李四',
    gender: '女',
    birthDate: '1992-05-15',
    relationship: '母亲',
    status: '在世'
  },
  {
    id: '3',
    name: '张小明',
    gender: '男',
    birthDate: '2020-03-10',
    relationship: '儿子',
    status: '在世'
  }
]

export function PeoplePage() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">人员管理</h1>
          <p className="text-muted-foreground">
            管理您的家族成员信息
          </p>
        </div>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          添加成员
        </Button>
      </div>
      
      {/* 搜索和过滤 */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索家族成员..."
            className="pl-8"
          />
        </div>
        <Button variant="outline">
          <Filter className="mr-2 h-4 w-4" />
          筛选
        </Button>
      </div>
      
      {/* 成员列表 */}
      <div className="grid gap-4">
        {mockPeople.map((person) => (
          <Card key={person.id} className="cursor-pointer hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg">{person.name}</CardTitle>
                  <CardDescription>
                    {person.gender} · {person.birthDate} · {person.relationship}
                  </CardDescription>
                </div>
                <Badge variant={person.status === '在世' ? 'default' : 'secondary'}>
                  {person.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm">
                  查看详情
                </Button>
                <Button variant="outline" size="sm">
                  编辑
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}