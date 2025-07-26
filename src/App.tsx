import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useProjects, useAppStore, useCurrentProject, useCreateProject } from "./hooks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Users, FolderOpen, TreePine, Database, Palette, Zap, Plus } from "lucide-react";
import "./App.css";

function App() {
  const [greetMsg, setGreetMsg] = useState("");
  const [name, setName] = useState("");
  
  // 项目创建表单状态
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  // 使用新的架构
  const { data: projects, isLoading, error, mutate } = useProjects();
  const currentProject = useCurrentProject();
  const { setCurrentProject } = useAppStore();
  const { trigger: createProject, isMutating: isCreating } = useCreateProject();

  async function greet() {
    setGreetMsg(await invoke("greet", { name }));
  }

  async function handleCreateProject() {
    if (!projectName.trim()) return;
    
    try {
      const newProject = await createProject({
        name: projectName.trim(),
        description: projectDescription.trim() || undefined,
      });
      
      // 清空表单
      setProjectName("");
      setProjectDescription("");
      
      // 刷新项目列表
      mutate();
      
      console.log("项目创建成功:", newProject);
    } catch (error) {
      console.error("项目创建失败:", error);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-6">
            <TreePine className="w-12 h-12 text-green-600 mr-3" />
            <h1 className="text-4xl font-bold bg-gradient-to-r from-green-600 to-blue-600 bg-clip-text text-transparent">
              族谱应用
            </h1>
          </div>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            基于 SWR + Tailwind CSS + Shadcn/ui 的现代化前端架构演示
          </p>
        </div>

        {/* Architecture Features */}
        <div className="grid md:grid-cols-3 gap-6 mb-12">
          <Card className="text-center border-0 shadow-md hover:shadow-lg transition-shadow">
            <CardHeader>
              <Zap className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <CardTitle className="text-lg">SWR 数据管理</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">轻量级数据获取，智能缓存，自动重新验证</p>
            </CardContent>
          </Card>
          
          <Card className="text-center border-0 shadow-md hover:shadow-lg transition-shadow">
            <CardHeader>
              <Palette className="w-8 h-8 text-purple-500 mx-auto mb-2" />
              <CardTitle className="text-lg">Tailwind + Shadcn</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">现代化设计系统，高质量组件库</p>
            </CardContent>
          </Card>
          
          <Card className="text-center border-0 shadow-md hover:shadow-lg transition-shadow">
            <CardHeader>
              <Database className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <CardTitle className="text-lg">类型安全</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-600">完整的 TypeScript 支持，端到端类型安全</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Project Creation Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Plus className="w-5 h-5 mr-2" />
                创建新项目
              </CardTitle>
              <CardDescription>测试项目创建和数据库初始化功能</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="project-name">项目名称</Label>
                <Input
                  id="project-name"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="例如：张氏家族"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="project-description">项目描述（可选）</Label>
                <Input
                  id="project-description"
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="简单描述这个族谱项目..."
                />
              </div>
              <Button 
                onClick={handleCreateProject}
                className="w-full"
                disabled={!projectName.trim() || isCreating}
              >
                {isCreating ? "创建中..." : "创建项目"}
              </Button>
            </CardContent>
          </Card>

          {/* Tauri Demo */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <img src="/tauri.svg" className="w-6 h-6 mr-2" alt="Tauri" />
                Tauri 功能演示
              </CardTitle>
              <CardDescription>测试与后端 Rust 代码的通信</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="greet-input">输入姓名</Label>
                <Input
                  id="greet-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="请输入姓名..."
                />
              </div>
              <Button 
                onClick={greet}
                className="w-full"
                disabled={!name.trim()}
              >
                打招呼
              </Button>
              {greetMsg && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-md">
                  <p className="text-green-800">{greetMsg}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Current Project Display */}
        <Card className="mt-8">
            <CardHeader>
              <CardTitle className="flex items-center">
                <FolderOpen className="w-5 h-5 mr-2" />
                当前项目
              </CardTitle>
            </CardHeader>
            <CardContent>
              {currentProject ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">{currentProject.name}</h3>
                      <p className="text-gray-600 text-sm">
                        {currentProject.description || "无描述"}
                      </p>
                    </div>
                    <Avatar>
                      <AvatarFallback className="bg-blue-100 text-blue-700">
                        {currentProject.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <div className="flex space-x-4 text-sm">
                    <div className="flex items-center">
                      <TreePine className="w-4 h-4 mr-1 text-green-500" />
                      <span>{currentProject.genealogy_count} 个族谱</span>
                    </div>
                    <div className="flex items-center">
                      <Users className="w-4 h-4 mr-1 text-blue-500" />
                      <span>{currentProject.total_person_count} 人</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <FolderOpen className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p>未选择项目</p>
                </div>
              )}
            </CardContent>
          </Card>

        {/* Projects List */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>项目列表</CardTitle>
            <CardDescription>
              演示 SWR 数据获取和状态管理
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                <p className="mt-2 text-gray-500">加载中...</p>
              </div>
            )}
            
            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-md">
                <p className="text-red-800">错误: {error.message}</p>
              </div>
            )}
            
            {projects && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">
                    总共 {projects.length} 个项目
                  </p>
                  <Badge variant="secondary">
                    SWR 数据
                  </Badge>
                </div>
                
                <div className="grid gap-4">
                  {projects.map((project) => (
                    <div
                      key={project.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Avatar>
                          <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-600 text-white">
                            {project.name.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <h4 className="font-medium">{project.name}</h4>
                          <p className="text-sm text-gray-600">
                            {project.description || "无描述"}
                          </p>
                          <div className="flex space-x-3 mt-1">
                            <Badge variant="outline" className="text-xs">
                              {project.genealogy_count} 族谱
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {project.total_person_count} 人
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant={currentProject?.id === project.id ? "default" : "outline"}
                        size="sm"
                        onClick={() => setCurrentProject(project)}
                      >
                        {currentProject?.id === project.id ? "已选择" : "选择"}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Architecture Status */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>架构状态</CardTitle>
            <CardDescription>前端技术栈集成情况</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    SWR 数据获取
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    Zustand 状态管理
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    Tailwind CSS
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    Shadcn/ui 组件
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    TypeScript 类型
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    Tauri API 封装
                  </span>
                  <Badge className="bg-green-100 text-green-800">已集成</Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default App;
