/**
 * 设置页面
 * 
 * 应用全局设置页面
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../router/types';

export default function SettingsPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Button variant="ghost" asChild className="mb-4">
          <Link to={ROUTES.PROJECTS}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            返回项目管理
          </Link>
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">设置</h1>
        <p className="text-gray-600 mt-2">管理应用程序设置和偏好</p>
      </div>

      <div className="grid gap-6 max-w-4xl">
        <Card>
          <CardHeader>
            <CardTitle>通用设置</CardTitle>
            <CardDescription>应用程序的基本配置选项</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-gray-600">设置功能正在开发中...</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>数据和隐私</CardTitle>
            <CardDescription>管理您的数据和隐私设置</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-gray-600">隐私设置功能正在开发中...</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>关于</CardTitle>
            <CardDescription>应用程序信息和帮助</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="text-sm text-gray-600">版本: 0.1.0</p>
              <p className="text-sm text-gray-600">基于 Tauri + React 构建</p>
              <p className="text-sm text-gray-600">本地优先的族谱管理应用</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}