/**
 * 应用设置页面
 */

import { Settings } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function SettingsPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">
          应用设置
        </h1>
        <p className="text-muted-foreground">
          管理您的应用偏好设置
        </p>
      </div>

      <Card>
        <CardContent className="py-12">
          <div className="text-center">
            <Settings className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">
              设置功能开发中
            </h3>
            <p className="text-muted-foreground">
              设置功能正在开发中，敬请期待
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}