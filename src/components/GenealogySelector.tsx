/**
 * 族谱选择器组件
 * 
 * 用于在侧边栏顶部显示和选择当前族谱
 */

import { useState, useEffect } from 'react';
import { ChevronDown, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useProject } from '@/context/ProjectContext';
import { projectApi } from '@/api';
import { Genealogy } from '@/types';

interface GenealogySelectorProps {
  selectedGenealogy?: Genealogy | null;
  onGenealogySelect: (genealogy: Genealogy) => void;
  className?: string;
}

export function GenealogySelector({ 
  selectedGenealogy, 
  onGenealogySelect, 
  className 
}: GenealogySelectorProps) {
  const { currentProject } = useProject();
  const [genealogies, setGenealogies] = useState<Genealogy[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // 获取项目的族谱列表
  const fetchGenealogies = async () => {
    if (!currentProject) return;

    setIsLoading(true);
    try {
      const result = await projectApi.getGenealogies(currentProject.id);
      setGenealogies(result || []);
    } catch (error) {
      console.error('获取族谱列表失败:', error);
      setGenealogies([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGenealogies();
  }, [currentProject]);

  // 如果没有选中项目，不显示组件
  if (!currentProject) {
    return null;
  }

  // 获取族谱显示名称
  const getGenealogyDisplayName = (genealogy: Genealogy) => {
    return genealogy.name || '未命名族谱';
  };

  // 获取族谱首字母作为头像
  const getGenealogyInitial = (genealogy: Genealogy) => {
    const name = getGenealogyDisplayName(genealogy);
    return name.charAt(0).toUpperCase();
  };

  return (
    <div className={cn('p-3', className)}>
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          当前族谱
        </p>
        
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                'w-full justify-between h-auto p-3 hover:bg-muted/50',
                selectedGenealogy && 'bg-primary/5 border border-primary/20'
              )}
            >
              <div className="flex items-center space-x-3 min-w-0">
                {selectedGenealogy ? (
                  <>
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                        {getGenealogyInitial(selectedGenealogy)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-sm font-medium text-foreground truncate">
                        {getGenealogyDisplayName(selectedGenealogy)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {selectedGenealogy.total_persons || 0} 人
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-muted text-muted-foreground">
                        <BookOpen className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-sm font-medium text-muted-foreground">
                        选择族谱
                      </p>
                      <p className="text-xs text-muted-foreground/60">
                        请选择要管理的族谱
                      </p>
                    </div>
                  </>
                )}
              </div>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent className="w-64" align="start">
            {isLoading ? (
              <DropdownMenuItem disabled>
                加载中...
              </DropdownMenuItem>
            ) : genealogies.length === 0 ? (
              <DropdownMenuItem disabled>
                暂无族谱
              </DropdownMenuItem>
            ) : (
              genealogies.map((genealogy) => (
                <DropdownMenuItem
                  key={genealogy.id}
                  onClick={() => onGenealogySelect(genealogy)}
                  className="p-3"
                >
                  <div className="flex items-center space-x-3 w-full">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">
                        {getGenealogyInitial(genealogy)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <p className="text-sm font-medium text-foreground truncate">
                          {getGenealogyDisplayName(genealogy)}
                        </p>
                        {genealogy.is_main && (
                          <Badge variant="secondary" className="text-xs">
                            主族谱
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {genealogy.total_persons || 0} 人 · 更新于 {new Date(genealogy.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </DropdownMenuItem>
              ))
            )}
            
            {genealogies.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-xs text-muted-foreground" disabled>
                  共 {genealogies.length} 个族谱
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}