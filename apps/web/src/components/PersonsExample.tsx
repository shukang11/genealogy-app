import React, { useState } from 'react';
import { usePersons, useCreatePerson, useUpdatePerson, useDeletePerson } from '../hooks/api';
import type { CreatePersonRequest, UpdatePersonRequest } from '../types/api';

// 人员列表组件示例
export function PersonsList() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  
  // 使用SWR hook获取人员列表
  const { persons, pagination, isLoading, error, revalidate } = usePersons({
    page,
    limit: 20,
    search: search || undefined
  });

  // 删除人员的mutation hook
  const { trigger: deletePerson, isMutating: isDeleting } = useDeletePerson();

  const handleDelete = async (id: string) => {
    if (confirm('确定要删除这个人员吗？')) {
      try {
        await deletePerson(id);
        // SWR会自动重新验证数据
      } catch (error) {
        alert('删除失败');
      }
    }
  };

  if (isLoading) return <div>加载中...</div>;
  if (error) return <div>错误: {error.message}</div>;

  return (
    <div className="p-6">
      <div className="mb-4">
        <input
          type="text"
          placeholder="搜索人员..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-4 py-2 border rounded-lg"
        />
        <button
          onClick={() => revalidate()}
          className="ml-2 px-4 py-2 bg-blue-500 text-white rounded-lg"
        >
          刷新
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {persons.map((person) => (
          <div key={person.id} className="border rounded-lg p-4">
            <h3 className="font-semibold">
              {person.firstName} {person.lastName}
            </h3>
            <p className="text-gray-600">{person.occupation}</p>
            <p className="text-sm text-gray-500">
              {person.birthDate && new Date(person.birthDate).getFullYear()}
              {person.birthDate && person.deathDate && ' - '}
              {person.deathDate && new Date(person.deathDate).getFullYear()}
            </p>
            <div className="mt-2 space-x-2">
              <button className="text-blue-600 hover:underline">
                编辑
              </button>
              <button
                onClick={() => handleDelete(person.id)}
                disabled={isDeleting}
                className="text-red-600 hover:underline disabled:opacity-50"
              >
                删除
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 分页 */}
      {pagination && (
        <div className="mt-6 flex justify-center space-x-2">
          <button
            onClick={() => setPage(page - 1)}
            disabled={page <= 1}
            className="px-4 py-2 border rounded-lg disabled:opacity-50"
          >
            上一页
          </button>
          <span className="px-4 py-2">
            第 {pagination.page} 页，共 {pagination.totalPages} 页
          </span>
          <button
            onClick={() => setPage(page + 1)}
            disabled={page >= pagination.totalPages}
            className="px-4 py-2 border rounded-lg disabled:opacity-50"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

// 创建人员表单组件示例
export function CreatePersonForm({ onSuccess }: { onSuccess?: () => void }) {
  const [formData, setFormData] = useState<CreatePersonRequest>({
    firstName: '',
    lastName: '',
    middleName: '',
    gender: 'UNKNOWN',
    birthDate: '',
    occupation: '',
    biography: ''
  });

  const { trigger: createPerson, isMutating: isCreating } = useCreatePerson();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      await createPerson({
        ...formData,
        birthDate: formData.birthDate || undefined,
        middleName: formData.middleName || undefined,
        occupation: formData.occupation || undefined,
        biography: formData.biography || undefined
      });
      
      // 重置表单
      setFormData({
        firstName: '',
        lastName: '',
        middleName: '',
        gender: 'UNKNOWN',
        birthDate: '',
        occupation: '',
        biography: ''
      });
      
      onSuccess?.();
    } catch (error) {
      alert('创建失败');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-6 border rounded-lg">
      <h2 className="text-xl font-semibold">添加新人员</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">姓</label>
          <input
            type="text"
            required
            value={formData.firstName}
            onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">名</label>
          <input
            type="text"
            required
            value={formData.lastName}
            onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">中间名</label>
          <input
            type="text"
            value={formData.middleName}
            onChange={(e) => setFormData(prev => ({ ...prev, middleName: e.target.value }))}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">性别</label>
          <select
            value={formData.gender}
            onChange={(e) => setFormData(prev => ({ ...prev, gender: e.target.value as any }))}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="UNKNOWN">未知</option>
            <option value="MALE">男</option>
            <option value="FEMALE">女</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">出生日期</label>
          <input
            type="date"
            value={formData.birthDate}
            onChange={(e) => setFormData(prev => ({ ...prev, birthDate: e.target.value }))}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">职业</label>
          <input
            type="text"
            value={formData.occupation}
            onChange={(e) => setFormData(prev => ({ ...prev, occupation: e.target.value }))}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">简介</label>
        <textarea
          rows={3}
          value={formData.biography}
          onChange={(e) => setFormData(prev => ({ ...prev, biography: e.target.value }))}
          className="w-full px-3 py-2 border rounded-lg"
        />
      </div>

      <button
        type="submit"
        disabled={isCreating}
        className="w-full py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
      >
        {isCreating ? '创建中...' : '创建人员'}
      </button>
    </form>
  );
}