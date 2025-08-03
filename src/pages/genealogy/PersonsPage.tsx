/**
 * 人员管理页面
 * 显示族谱中的所有人员，提供创建、编辑、搜索等功能
 */

import { useParams, useNavigate } from 'react-router-dom';
import {
  User,
  UserPlus,
  Search,
  Filter,
  Edit,
  Trash2,
  Calendar,
  MapPin,
  Heart,
  Users,
  Clock,
  Link
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { personApi, relationshipApi } from '@/api';
import { Person, Gender, Relationship, CreateRelationshipInput, RelationshipType } from '@/types';

export default function PersonsPage() {
  const { genealogyId, projectId } = useParams();
  const navigate = useNavigate();
  const [persons, setPersons] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  
  // 关系管理状态
  const [isRelationshipDialogOpen, setIsRelationshipDialogOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [personRelationships, setPersonRelationships] = useState<Relationship[]>([]);
  const [isAddingRelationship, setIsAddingRelationship] = useState(false);
  const [newRelationship, setNewRelationship] = useState<CreateRelationshipInput>({
    person1_id: '',
    person2_id: '',
    relationship_type: 'Other',
    description: ''
  });

  // 获取人员列表
  const fetchPersons = async () => {
    if (!genealogyId) return;

    try {
      setIsLoading(true);
      const result = await personApi.getByGenealogy(genealogyId);
      setPersons(result || []);
    } catch (error) {
      console.error('获取人员列表失败:', error);
      setPersons([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPersons();
  }, [genealogyId]);

  // 导航到添加人员页面
  const handleAddPerson = () => {
    if (projectId && genealogyId) {
      // 使用绝对路径导航到添加人员页面
      navigate(`/project/${projectId}/genealogy/${genealogyId}/persons/add`);
    }
  };

  // 导航到编辑人员页面
  const handleEditPerson = (person: Person) => {
    if (projectId && genealogyId) {
      // 使用绝对路径导航到编辑人员页面
      navigate(`/project/${projectId}/genealogy/${genealogyId}/persons/${person.id}/edit`);
    }
  };

  // 删除人员
  const handleDeletePerson = async (person: Person) => {
    if (!genealogyId || !confirm(`确定要删除 ${formatName(person)} 吗？此操作不可撤销。`)) return;

    setIsDeleting(person.id);
    try {
      await personApi.delete(genealogyId, person.id);
      console.log('人员删除成功');

      // 刷新人员列表
      await fetchPersons();
    } catch (error) {
      console.error('删除人员失败:', error);
    } finally {
      setIsDeleting(null);
    }
  };

  // 打开关系管理对话框
  const handleOpenRelationships = async (person: Person) => {
    if (!genealogyId) return;
    
    setSelectedPerson(person);
    setNewRelationship({
      person1_id: person.id,
      person2_id: '',
      relationship_type: 'Other',
      description: ''
    });
    
    try {
      const relationships = await relationshipApi.getByGenealogy(genealogyId);
      // 筛选出与该人员相关的关系
      const personRels = relationships.filter(rel => 
        rel.person1_id === person.id || rel.person2_id === person.id
      );
      setPersonRelationships(personRels);
    } catch (error) {
      console.error('获取关系列表失败:', error);
      setPersonRelationships([]);
    }
    
    setIsRelationshipDialogOpen(true);
  };

  // 添加关系
  const handleAddRelationship = async () => {
    if (!genealogyId || !newRelationship.person2_id) return;

    setIsAddingRelationship(true);
    try {
      const result = await relationshipApi.create(genealogyId, newRelationship);
      console.log('关系创建成功:', result);

      // 刷新关系列表
      const relationships = await relationshipApi.getByGenealogy(genealogyId);
      const personRels = relationships.filter(rel => 
        rel.person1_id === selectedPerson?.id || rel.person2_id === selectedPerson?.id
      );
      setPersonRelationships(personRels);

      // 重置表单
      setNewRelationship({
        person1_id: selectedPerson?.id || '',
        person2_id: '',
        relationship_type: 'Other',
        description: ''
      });
    } catch (error) {
      console.error('创建关系失败:', error);
    } finally {
      setIsAddingRelationship(false);
    }
  };

  // 删除关系
  const handleDeleteRelationship = async (relationshipId: string) => {
    if (!genealogyId || !confirm('确定要删除这个关系吗？')) return;

    try {
      await relationshipApi.delete(genealogyId, relationshipId);
      console.log('关系删除成功');

      // 刷新关系列表
      const relationships = await relationshipApi.getByGenealogy(genealogyId);
      const personRels = relationships.filter(rel => 
        rel.person1_id === selectedPerson?.id || rel.person2_id === selectedPerson?.id
      );
      setPersonRelationships(personRels);
    } catch (error) {
      console.error('删除关系失败:', error);
    }
  };

  // 获取关系类型的中文名称
  const getRelationshipTypeName = (type: RelationshipType) => {
    const typeNames = {
      Parent: '父母',
      Child: '子女',
      Spouse: '配偶',
      Sibling: '兄弟姊妹',
      Other: '其他'
    };
    return typeNames[type];
  };

  // 获取关系中的另一个人员
  const getRelatedPerson = (relationship: Relationship, currentPersonId: string) => {
    const relatedPersonId = relationship.person1_id === currentPersonId 
      ? relationship.person2_id 
      : relationship.person1_id;
    return persons.find(p => p.id === relatedPersonId);
  };

  // 过滤搜索结果
  const filteredPersons = persons.filter(person => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      person.first_name?.toLowerCase().includes(query) ||
      person.last_name?.toLowerCase().includes(query) ||
      person.middle_name?.toLowerCase().includes(query) ||
      person.courtesy_name?.toLowerCase().includes(query) ||
      person.aliases?.some(alias => alias.toLowerCase().includes(query)) ||
      person.occupation?.toLowerCase().includes(query) ||
      person.birth_place?.toLowerCase().includes(query) ||
      person.death_place?.toLowerCase().includes(query) ||
      person.birth_year_text?.toLowerCase().includes(query) ||
      person.death_year_text?.toLowerCase().includes(query)
    );
  });

  // 格式化姓名
  const formatName = (person: Person) => {
    const parts = [person.last_name, person.first_name].filter(Boolean);
    let name = parts.join('') || '无名称';
    
    // 添加字号
    if (person.courtesy_name) {
      name += ` 字${person.courtesy_name}`;
    }
    
    return name;
  };

  // 格式化世代显示
  const formatGeneration = (person: Person) => {
    if (!person.generation) return '';
    
    let generationText = `第${person.generation}世`;
    
    if (person.generation_method && person.generation_method !== 'auto') {
      const methodText = {
        'manual': '(手动)',
        'paternal': '(父系)',
        'maternal': '(母系)'
      }[person.generation_method] || '';
      generationText += methodText;
    }
    
    return generationText;
  };

  // 格式化出生死亡信息
  const formatLifespan = (person: Person) => {
    const birth = person.birth_year_text || (person.birth_date ? new Date(person.birth_date).getFullYear().toString() : '');
    const death = person.death_year_text || (person.death_date ? new Date(person.death_date).getFullYear().toString() : '');
    
    if (birth && death) {
      return `${birth} - ${death}`;
    } else if (birth) {
      return `${birth} -`;
    } else if (death) {
      return `? - ${death}`;
    }
    return '';
  };

  // 获取性别标记
  const getGenderBadge = (gender: Gender) => {
    const variants = {
      Male: { text: '男', className: 'bg-blue-100 text-blue-800' },
      Female: { text: '女', className: 'bg-pink-100 text-pink-800' },
      Unknown: { text: '未知', className: 'bg-gray-100 text-gray-800' }
    };
    const variant = variants[gender];
    return <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${variant.className}`}>{variant.text}</span>;
  };

  // 格式化日期
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return null;
    try {
      // 处理ISO 8601格式的日期字符串
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr; // 如果无法解析，返回原字符串
      return date.toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 页面标题和操作 */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center">
            <Users className="h-8 w-8 mr-3 text-primary" />
            人员管理
          </h1>
          <p className="text-muted-foreground mt-2">
            管理族谱中的所有家族成员信息
          </p>
        </div>
        <Button onClick={handleAddPerson}>
          <UserPlus className="h-4 w-4 mr-2" />
          添加人员
        </Button>
      </div>

      {/* 搜索和筛选区域 */}
      <div className="flex items-center space-x-4 mb-6">
        <div className="flex-1 max-w-sm relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索人员姓名、地点..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button variant="outline" size="sm">
          <Filter className="h-4 w-4 mr-2" />
          筛选
        </Button>
      </div>

      {/* 统计信息 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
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
              <Heart className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">在世</p>
              <p className="text-lg font-semibold">
                {persons.filter(p => p.is_living).length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="p-2 bg-blue-500/10 rounded-full mr-3">
              <User className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">男性</p>
              <p className="text-lg font-semibold">
                {persons.filter(p => p.gender === 'Male').length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="p-2 bg-pink-500/10 rounded-full mr-3">
              <User className="h-4 w-4 text-pink-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">女性</p>
              <p className="text-lg font-semibold">
                {persons.filter(p => p.gender === 'Female').length}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 人员列表 */}
      {isLoading ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">加载人员中...</p>
            </div>
          </CardContent>
        </Card>
      ) : filteredPersons.length === 0 ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <Users className="h-16 w-16 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                {searchQuery ? '没有找到匹配的人员' : '还没有人员'}
              </h3>
              <p className="text-muted-foreground mb-6">
                {searchQuery 
                  ? '尝试使用不同的搜索词或清空搜索条件'
                  : '添加您的第一个家族成员，开始建立家族档案'
                }
              </p>
              {!searchQuery && (
                <Button onClick={handleAddPerson}>
                  <UserPlus className="h-4 w-4 mr-2" />
                  添加第一个人员
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPersons.map((person) => (
            <Card key={person.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start space-x-3">
                  <Avatar className="h-12 w-12">
                    <AvatarFallback className="bg-primary/10 text-primary font-medium">
                      {(person.last_name?.[0] || '') + (person.first_name?.[0] || '?')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <CardTitle className="text-base truncate">
                        {formatName(person)}
                      </CardTitle>
                      {getGenderBadge(person.gender)}
                    </div>
                    <div className="flex items-center space-x-2 text-xs">
                      {formatGeneration(person) && (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                          {formatGeneration(person)}
                        </span>
                      )}
                      {person.is_living ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          在世
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                          已故
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-2 text-sm text-muted-foreground">
                  {/* 生卒年信息 - 优先显示模糊文本 */}
                  {formatLifespan(person) && (
                    <div className="flex items-center space-x-2">
                      <Calendar className="h-3 w-3" />
                      <span>{formatLifespan(person)}</span>
                    </div>
                  )}
                  
                  {/* 出生地信息 */}
                  {person.birth_place && (
                    <div className="flex items-center space-x-2">
                      <MapPin className="h-3 w-3" />
                      <span className="truncate">{person.birth_place}</span>
                    </div>
                  )}
                  
                  {/* 职业信息 */}
                  {person.occupation && (
                    <div className="flex items-center space-x-2">
                      <User className="h-3 w-3" />
                      <span className="truncate">{person.occupation}</span>
                    </div>
                  )}
                  
                  {/* 别名信息 */}
                  {person.aliases && person.aliases.length > 0 && (
                    <div className="flex items-center space-x-2">
                      <span className="text-xs">别名: {person.aliases.join(', ')}</span>
                    </div>
                  )}
                </div>
                
                <div className="flex items-center justify-between mt-4">
                  <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    <span>{formatDate(person.updated_at)}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => handleOpenRelationships(person)}
                      disabled={isDeleting === person.id}
                    >
                      <Link className="h-3 w-3" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => handleEditPerson(person)}
                      disabled={isDeleting === person.id}
                    >
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => handleDeletePerson(person)}
                      disabled={isDeleting === person.id}
                    >
                      {isDeleting === person.id ? (
                        <div className="animate-spin rounded-full h-3 w-3 border-b border-current" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* 关系管理对话框 */}
      <Dialog open={isRelationshipDialogOpen} onOpenChange={setIsRelationshipDialogOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>
              {selectedPerson ? `${formatName(selectedPerson)} 的家族关系` : '关系管理'}
            </DialogTitle>
            <DialogDescription>
              查看和管理该人员的所有家族关系
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6">
            {/* 现有关系列表 */}
            <div className="space-y-4">
              <h4 className="font-medium">现有关系</h4>
              {personRelationships.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无关系记录</p>
              ) : (
                <div className="space-y-2">
                  {personRelationships.map((relationship) => {
                    const relatedPerson = getRelatedPerson(relationship, selectedPerson?.id || '');
                    return (
                      <div key={relationship.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center space-x-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">
                              {relatedPerson ? 
                                ((relatedPerson.last_name?.[0] || '') + (relatedPerson.first_name?.[0] || '?')) :
                                '?'
                              }
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-sm">
                              {relatedPerson ? formatName(relatedPerson) : '未知人员'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {getRelationshipTypeName(relationship.relationship_type)}
                              {relationship.description && ` - ${relationship.description}`}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteRelationship(relationship.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 添加新关系 */}
            <div className="space-y-4 border-t pt-4">
              <h4 className="font-medium">添加新关系</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">选择人员</label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={newRelationship.person2_id}
                    onChange={(e) => setNewRelationship({
                      ...newRelationship,
                      person2_id: e.target.value
                    })}
                  >
                    <option value="">请选择人员</option>
                    {persons
                      .filter(p => p.id !== selectedPerson?.id)
                      .map(person => (
                        <option key={person.id} value={person.id}>
                          {formatName(person)}
                        </option>
                      ))
                    }
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">关系类型</label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={newRelationship.relationship_type}
                    onChange={(e) => setNewRelationship({
                      ...newRelationship,
                      relationship_type: e.target.value as RelationshipType
                    })}
                  >
                    <option value="Parent">父母</option>
                    <option value="Child">子女</option>
                    <option value="Spouse">配偶</option>
                    <option value="Sibling">兄弟姊妹</option>
                    <option value="Other">其他</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">备注描述</label>
                <Input
                  value={newRelationship.description || ''}
                  onChange={(e) => setNewRelationship({
                    ...newRelationship,
                    description: e.target.value
                  })}
                  placeholder="可选，例如：长子、次女等"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setNewRelationship({
                      person1_id: selectedPerson?.id || '',
                      person2_id: '',
                      relationship_type: 'Other',
                      description: ''
                    });
                  }}
                >
                  重置
                </Button>
                <Button
                  onClick={handleAddRelationship}
                  disabled={!newRelationship.person2_id || isAddingRelationship}
                >
                  {isAddingRelationship ? '添加中...' : '添加关系'}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}