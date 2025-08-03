/**
 * 添加人员页面
 * 专门的页面用于添加新的家族成员，提供更好的用户体验
 */

import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { personApi } from '@/api';
import { CreatePersonInput, Gender, Privacy, GenerationMethod } from '@/types';

export default function AddPersonPage() {
  const { genealogyId, projectId } = useParams();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 表单状态
  const [formData, setFormData] = useState<CreatePersonInput>({
    genealogy_id: genealogyId || '',
    first_name: '',
    last_name: '',
    middle_name: '',
    courtesy_name: '',
    aliases: [],
    generation: undefined,
    generation_method: 'auto',
    generation_notes: '',
    gender: 'Unknown',
    birth_date: '',
    death_date: '',
    birth_year_text: '',
    death_year_text: '',
    birth_place: '',
    death_place: '',
    occupation: '',
    biography: '',
    avatar: '',
    is_living: true,
    privacy: 'Public'
  });

  // 创建人员
  const handleSubmit = async () => {
    if (!genealogyId || !formData.first_name?.trim() || !formData.last_name?.trim()) {
      alert('请填写必填字段：姓和名');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await personApi.create(genealogyId, {
        ...formData,
        genealogy_id: genealogyId,
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        middle_name: formData.middle_name?.trim() || undefined,
        courtesy_name: formData.courtesy_name?.trim() || undefined,
        birth_place: formData.birth_place?.trim() || undefined,
        death_place: formData.death_place?.trim() || undefined,
        birth_year_text: formData.birth_year_text?.trim() || undefined,
        death_year_text: formData.death_year_text?.trim() || undefined,
        occupation: formData.occupation?.trim() || undefined,
        biography: formData.biography?.trim() || undefined,
        generation_notes: formData.generation_notes?.trim() || undefined,
      });

      console.log('人员创建成功:', result);
      
      // 返回人员列表页面
      if (projectId && genealogyId) {
        navigate(`/project/${projectId}/genealogy/${genealogyId}/persons`);
      }
    } catch (error) {
      console.error('创建人员失败:', error);
      alert('创建人员失败，请重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 取消操作
  const handleCancel = () => {
    if (projectId && genealogyId) {
      navigate(`/project/${projectId}/genealogy/${genealogyId}/persons`);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* 页面标题和操作 */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCancel}
            className="p-2"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-foreground">
              添加新人员
            </h1>
            <p className="text-muted-foreground mt-2">
              填写详细的人员信息，创建新的家族成员记录
            </p>
          </div>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
            <X className="h-4 w-4 mr-2" />
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !formData.first_name?.trim() || !formData.last_name?.trim()}>
            <Save className="h-4 w-4 mr-2" />
            {isSubmitting ? '保存中...' : '保存'}
          </Button>
        </div>
      </div>

      {/* 表单内容 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* 左列 */}
        <div className="space-y-6">
          {/* 基本信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">基本信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="last-name">姓 *</Label>
                  <Input
                    id="last-name"
                    value={formData.last_name || ''}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    placeholder="张"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="first-name">名 *</Label>
                  <Input
                    id="first-name"
                    value={formData.first_name || ''}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    placeholder="三"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="middle-name">字/号</Label>
                <Input
                  id="middle-name"
                  value={formData.middle_name || ''}
                  onChange={(e) => setFormData({ ...formData, middle_name: e.target.value })}
                  placeholder="可选的中间名或小名"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="courtesy-name">字号</Label>
                <Input
                  id="courtesy-name"
                  value={formData.courtesy_name || ''}
                  onChange={(e) => setFormData({ ...formData, courtesy_name: e.target.value })}
                  placeholder="如：奎山"
                />
              </div>

              <div className="space-y-2">
                <Label>性别</Label>
                <div className="flex gap-4">
                  {(['Male', 'Female', 'Unknown'] as Gender[]).map((gender) => (
                    <label key={gender} className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value={gender}
                        checked={formData.gender === gender}
                        onChange={(e) => setFormData({ ...formData, gender: e.target.value as Gender })}
                        className="h-4 w-4"
                      />
                      <span className="text-sm">
                        {gender === 'Male' ? '男' : gender === 'Female' ? '女' : '未知'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>隐私设置</Label>
                <div className="flex gap-4">
                  {(['Public', 'Family', 'Private'] as Privacy[]).map((privacy) => (
                    <label key={privacy} className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="privacy"
                        value={privacy}
                        checked={formData.privacy === privacy}
                        onChange={(e) => setFormData({ ...formData, privacy: e.target.value as Privacy })}
                        className="h-4 w-4"
                      />
                      <span className="text-sm">
                        {privacy === 'Public' ? '公开' : privacy === 'Family' ? '家族' : '私密'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 世代信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">世代信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="generation">世代</Label>
                  <Input
                    id="generation"
                    type="number"
                    min="1"
                    max="50"
                    value={formData.generation || ''}
                    onChange={(e) => setFormData({ ...formData, generation: e.target.value ? parseInt(e.target.value) : undefined })}
                    placeholder="第几世 (如: 5)"
                  />
                </div>
                <div className="space-y-2">
                  <Label>确定方式</Label>
                  <select
                    value={formData.generation_method || 'auto'}
                    onChange={(e) => setFormData({ ...formData, generation_method: e.target.value as GenerationMethod })}
                    className="w-full px-3 py-2 border rounded-md"
                  >
                    <option value="auto">自动计算</option>
                    <option value="manual">手动设置</option>
                    <option value="paternal">按父系</option>
                    <option value="maternal">按母系</option>
                  </select>
                </div>
              </div>
              {formData.generation_method !== 'auto' && (
                <div className="space-y-2">
                  <Label>世代备注</Label>
                  <Textarea
                    placeholder="世代备注：解释特殊情况..."
                    value={formData.generation_notes || ''}
                    onChange={(e) => setFormData({ ...formData, generation_notes: e.target.value })}
                    rows={3}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* 职业与简介 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">职业与简介</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="occupation">职业</Label>
                <Input
                  id="occupation"
                  value={formData.occupation || ''}
                  onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                  placeholder="如：文人、商人、医生"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="biography">生平简介</Label>
                <Textarea
                  id="biography"
                  value={formData.biography || ''}
                  onChange={(e) => setFormData({ ...formData, biography: e.target.value })}
                  placeholder="记录重要生平事迹..."
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 右列 */}
        <div className="space-y-6">
          {/* 出生信息 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">出生信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="birth-date">出生日期</Label>
                <Input
                  id="birth-date"
                  type="date"
                  value={formData.birth_date || ''}
                  onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>模糊出生年代</Label>
                <Input
                  placeholder="如：明朝末年、清朝康熙年间"
                  value={formData.birth_year_text || ''}
                  onChange={(e) => setFormData({ ...formData, birth_year_text: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="birth-place">出生地点</Label>
                <Input
                  id="birth-place"
                  value={formData.birth_place || ''}
                  onChange={(e) => setFormData({ ...formData, birth_place: e.target.value })}
                  placeholder="北京市"
                />
              </div>
            </CardContent>
          </Card>

          {/* 生存状态 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">生存状态</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_living}
                    onChange={(e) => setFormData({ ...formData, is_living: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span className="text-sm font-medium">在世</span>
                </label>
              </div>

              {!formData.is_living && (
                <div className="space-y-4 pt-4 border-t">
                  <div className="space-y-2">
                    <Label htmlFor="death-date">去世日期</Label>
                    <Input
                      id="death-date"
                      type="date"
                      value={formData.death_date || ''}
                      onChange={(e) => setFormData({ ...formData, death_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>模糊去世年代</Label>
                    <Input
                      placeholder="如：清朝光绪年间、民国初年"
                      value={formData.death_year_text || ''}
                      onChange={(e) => setFormData({ ...formData, death_year_text: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="death-place">去世地点</Label>
                    <Input
                      id="death-place"
                      value={formData.death_place || ''}
                      onChange={(e) => setFormData({ ...formData, death_place: e.target.value })}
                      placeholder="上海市"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 底部操作栏 */}
      <div className="sticky bottom-0 bg-background border-t mt-8 pt-4">
        <div className="flex justify-end space-x-2">
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !formData.first_name?.trim() || !formData.last_name?.trim()}>
            {isSubmitting ? '保存中...' : '保存人员'}
          </Button>
        </div>
      </div>
    </div>
  );
}