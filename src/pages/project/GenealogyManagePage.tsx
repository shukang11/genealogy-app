/**
 * 族谱管理页面
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function GenealogyManagePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">族谱管理</h1>
        <p className="text-gray-600 mt-2">管理项目中的所有族谱</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>族谱列表</CardTitle>
          <CardDescription>此功能正在开发中</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-gray-600">族谱管理功能将在后续版本中实现</p>
        </CardContent>
      </Card>
    </div>
  );
}