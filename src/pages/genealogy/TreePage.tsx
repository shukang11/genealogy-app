/**
 * 族谱树图页面
 * 显示交互式的家族树可视化图表
 */

import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  TreePine,
  Users,
  Search,
  Maximize2,
  Minimize2,
  RotateCw,
  Download,
  Settings
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { personApi, relationshipApi, familyTreeApi } from '@/api';
import { Person, Relationship, FamilyTreeNode } from '@/types';

export default function TreePage() {
  const { genealogyId } = useParams();
  const [persons, setPersons] = useState<Person[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [treeData, setTreeData] = useState<FamilyTreeNode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  // 树配置
  const [treeConfig, setTreeConfig] = useState({
    generations: 3,
    direction: 'both' as 'ancestors' | 'descendants' | 'both'
  });

  // 获取数据
  const fetchData = async () => {
    if (!genealogyId) return;

    try {
      setIsLoading(true);
      const [personsData, relationshipsData] = await Promise.all([
        personApi.getByGenealogy(genealogyId),
        relationshipApi.getByGenealogy(genealogyId)
      ]);
      
      setPersons(personsData || []);
      setRelationships(relationshipsData || []);
      
      // 如果有人员数据，默认选择第一个人员作为根节点
      if (personsData && personsData.length > 0 && !selectedPerson) {
        setSelectedPerson(personsData[0]);
      }
    } catch (error) {
      console.error('获取数据失败:', error);
      setPersons([]);
      setRelationships([]);
    } finally {
      setIsLoading(false);
    }
  };

  // 生成家族树数据
  const generateTreeData = async () => {
    if (!genealogyId || !selectedPerson) return;

    try {
      const tree = await familyTreeApi.build(
        genealogyId,
        selectedPerson.id,
        treeConfig.generations,
        treeConfig.direction
      );
      setTreeData(tree);
    } catch (error) {
      console.error('生成家族树失败:', error);
      // 如果后端API不可用，使用简单的本地算法生成树
      const simpleTree = generateSimpleTree(selectedPerson);
      setTreeData(simpleTree);
    }
  };

  // 简单的本地树生成算法（作为后备方案）
  const generateSimpleTree = (rootPerson: Person): FamilyTreeNode => {
    const getRelatedPersons = (personId: string, relType: string) => {
      return relationships
        .filter(rel => 
          (rel.person1_id === personId && rel.relationship_type === relType) ||
          (rel.person2_id === personId && rel.relationship_type === relType)
        )
        .map(rel => {
          const relatedId = rel.person1_id === personId ? rel.person2_id : rel.person1_id;
          return persons.find(p => p.id === relatedId);
        })
        .filter(Boolean) as Person[];
    };

    const children = getRelatedPersons(rootPerson.id, 'Child');
    const parents = getRelatedPersons(rootPerson.id, 'Parent');
    const spouses = getRelatedPersons(rootPerson.id, 'Spouse');

    return {
      person: rootPerson,
      children: children.map(child => ({ person: child })),
      parents: parents.map(parent => ({ person: parent })),
      spouse: spouses[0] // 只取第一个配偶
    };
  };

  useEffect(() => {
    fetchData();
  }, [genealogyId]);

  useEffect(() => {
    if (selectedPerson) {
      generateTreeData();
    }
  }, [selectedPerson, treeConfig]);

  // 格式化姓名
  const formatName = (person: Person) => {
    const parts = [person.last_name, person.first_name, person.middle_name].filter(Boolean);
    return parts.join(' ') || '无名称';
  };

  // 人员节点组件
  const PersonNode = ({ person, isRoot = false }: { person: Person; isRoot?: boolean }) => (
    <div 
      className={`p-3 border rounded-lg bg-white shadow-sm cursor-pointer transition-all hover:shadow-md ${
        isRoot ? 'border-primary bg-primary/5' : 'border-gray-200'
      }`}
      onClick={() => setSelectedPerson(person)}
    >
      <div className="flex items-center space-x-3">
        <Avatar className="h-10 w-10">
          <AvatarFallback className="bg-primary/10 text-primary font-medium">
            {(person.last_name?.[0] || '') + (person.first_name?.[0] || '?')}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{formatName(person)}</p>
          <div className="flex items-center space-x-2 mt-1">
            <Badge 
              variant="secondary" 
              className={person.gender === 'Male' ? 'bg-blue-100 text-blue-800' : 
                         person.gender === 'Female' ? 'bg-pink-100 text-pink-800' : 
                         'bg-gray-100 text-gray-800'}
            >
              {person.gender === 'Male' ? '男' : person.gender === 'Female' ? '女' : '未知'}
            </Badge>
            {person.is_living ? (
              <Badge variant="secondary" className="bg-green-100 text-green-800">在世</Badge>
            ) : (
              <Badge variant="secondary" className="bg-gray-100 text-gray-800">已故</Badge>
            )}
          </div>
          {person.birth_date && (
            <p className="text-xs text-muted-foreground mt-1">
              生于 {new Date(person.birth_date).getFullYear()}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  // 简单的树形布局组件
  const TreeLayout = ({ tree }: { tree: FamilyTreeNode }) => (
    <div className="flex flex-col items-center space-y-6 p-8">
      {/* 父母层 */}
      {tree.parents && tree.parents.length > 0 && (
        <div className="flex space-x-8">
          {tree.parents.map((parent, index) => (
            <PersonNode key={parent.person.id} person={parent.person} />
          ))}
        </div>
      )}
      
      {/* 连接线 */}
      {tree.parents && tree.parents.length > 0 && (
        <div className="w-px h-8 bg-gray-300"></div>
      )}
      
      {/* 当前人员和配偶 */}
      <div className="flex items-center space-x-8">
        <PersonNode person={tree.person} isRoot />
        {tree.spouse && (
          <>
            <div className="flex items-center">
              <div className="w-8 h-px bg-gray-300"></div>
              <div className="w-2 h-2 bg-red-400 rounded-full mx-2"></div>
              <div className="w-8 h-px bg-gray-300"></div>
            </div>
            <PersonNode person={tree.spouse} />
          </>
        )}
      </div>
      
      {/* 连接到子女的线 */}
      {tree.children && tree.children.length > 0 && (
        <div className="w-px h-8 bg-gray-300"></div>
      )}
      
      {/* 子女层 */}
      {tree.children && tree.children.length > 0 && (
        <div className="flex space-x-8 flex-wrap justify-center">
          {tree.children.map((child, index) => (
            <PersonNode key={child.person.id} person={child.person} />
          ))}
        </div>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">加载族谱数据中...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (persons.length === 0) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <TreePine className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                还没有人员数据
              </h3>
              <p className="text-muted-foreground mb-6">
                请先在人员管理页面添加家族成员，然后建立他们之间的关系
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={`${isFullscreen ? 'fixed inset-0 bg-white z-50' : 'container mx-auto px-4 py-8'}`}>
      {/* 页面标题和控制 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center">
            <TreePine className="h-8 w-8 mr-3 text-primary" />
            族谱树图
          </h1>
          <p className="text-muted-foreground mt-2">
            交互式家族关系可视化图表
          </p>
        </div>
        
        <div className="flex items-center space-x-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Settings className="h-4 w-4 mr-2" />
                设置
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>树图设置</DialogTitle>
                <DialogDescription>
                  调整家族树的显示方式
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>根人员</Label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={selectedPerson?.id || ''}
                    onChange={(e) => {
                      const person = persons.find(p => p.id === e.target.value);
                      if (person) setSelectedPerson(person);
                    }}
                  >
                    {persons.map(person => (
                      <option key={person.id} value={person.id}>
                        {formatName(person)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>显示代数: {treeConfig.generations}</Label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={treeConfig.generations}
                    onChange={(e) => setTreeConfig({
                      ...treeConfig,
                      generations: parseInt(e.target.value)
                    })}
                    className="w-full"
                  />
                </div>
                <div className="space-y-2">
                  <Label>显示方向</Label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={treeConfig.direction}
                    onChange={(e) => setTreeConfig({
                      ...treeConfig,
                      direction: e.target.value as 'ancestors' | 'descendants' | 'both'
                    })}
                  >
                    <option value="ancestors">祖先</option>
                    <option value="descendants">后代</option>
                    <option value="both">双向</option>
                  </select>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsFullscreen(!isFullscreen)}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* 族谱树图 */}
      <Card className="min-h-[600px]">
        <CardContent className="p-0">
          {treeData ? (
            <div className="overflow-auto" style={{ minHeight: '600px' }}>
              <TreeLayout tree={treeData} />
            </div>
          ) : (
            <div className="flex items-center justify-center py-24">
              <div className="text-center">
                <TreePine className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground">选择一个人员作为根节点来显示家族树</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 统计信息 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="p-2 bg-blue-500/10 rounded-full mr-3">
              <Users className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">总人数</p>
              <p className="text-lg font-semibold">{persons.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="p-2 bg-green-500/10 rounded-full mr-3">
              <TreePine className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">关系数</p>
              <p className="text-lg font-semibold">{relationships.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="p-2 bg-purple-500/10 rounded-full mr-3">
              <Search className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">当前根节点</p>
              <p className="text-lg font-semibold truncate">
                {selectedPerson ? formatName(selectedPerson) : '未选择'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}