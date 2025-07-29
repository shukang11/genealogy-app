import { useState } from "react";
import { useProjects, useAppStore, useCurrentProject, useCreateProject } from "./hooks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TreePine, Plus, Home, Settings } from "lucide-react";
import "./App.css";

function App() {
  const [currentView, setCurrentView] = useState("projects");

  // 项目创建表单状态
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  // 使用新的架构
  const { data: projects, isLoading, error, mutate } = useProjects();
  const currentProject = useCurrentProject();
  const { setCurrentProject } = useAppStore();
  const { trigger: createProject, isMutating: isCreating } = useCreateProject();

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
    <div className="h-screen bg-gray-50 flex">
      {/* 侧边栏 */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
        {/* Logo */}
        <div className="flex items-center px-6 py-4 border-b border-gray-200">
          <TreePine className="w-8 h-8 text-green-600 mr-3" />
          <h1 className="text-xl font-semibold text-gray-900">族谱应用</h1>
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 px-4 py-4 space-y-2">
          <button
            onClick={() => setCurrentView("projects")}
            className={`w-full flex items-center px-3 py-2 text-left rounded-md ${currentView === "projects"
              ? "bg-blue-50 text-blue-700"
              : "text-gray-700 hover:bg-gray-50"
              }`}
          >
            <Home className="w-5 h-5 mr-3" />
            项目管理
          </button>
          <button
            onClick={() => setCurrentView("genealogy")}
            className={`w-full flex items-center px-3 py-2 text-left rounded-md ${currentView === "genealogy"
              ? "bg-blue-50 text-blue-700"
              : "text-gray-700 hover:bg-gray-50"
              }`}
          >
            <TreePine className="w-5 h-5 mr-3" />
            族谱管理
          </button>
          <button
            onClick={() => setCurrentView("settings")}
            className={`w-full flex items-center px-3 py-2 text-left rounded-md ${currentView === "settings"
              ? "bg-blue-50 text-blue-700"
              : "text-gray-700 hover:bg-gray-50"
              }`}
          >
            <Settings className="w-5 h-5 mr-3" />
            设置
          </button>
        </nav>

        {/* 当前项目信息 */}
        {currentProject && (
          <div className="px-4 py-4 border-t border-gray-200">
            <div className="flex items-center space-x-3">
              <Avatar className="w-10 h-10">
                <AvatarFallback className="bg-blue-100 text-blue-700 text-sm">
                  {currentProject.name.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {currentProject.name}
                </p>
                <p className="text-xs text-gray-500">
                  {currentProject.genealogy_count} 族谱
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 主内容区 */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 顶部栏 */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold text-gray-900">
              {currentView === "projects" && "项目管理"}
              {currentView === "genealogy" && "族谱管理"}
              {currentView === "settings" && "设置"}
            </h2>
          </div>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 overflow-auto p-6">
          {currentView === "projects" && (
            <div className="space-y-6">
              {/* 项目创建 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Plus className="w-5 h-5 mr-2" />
                    创建新项目
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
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
                  </div>
                  <Button
                    onClick={handleCreateProject}
                    disabled={!projectName.trim() || isCreating}
                  >
                    {isCreating ? "创建中..." : "创建项目"}
                  </Button>
                </CardContent>
              </Card>

              {/* 项目列表 */}
              <Card>
                <CardHeader>
                  <CardTitle>项目列表</CardTitle>
                  <CardDescription>
                    {projects?.length || 0} 个项目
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
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {currentView === "genealogy" && (
            <div className="text-center py-12">
              <TreePine className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">族谱管理</h3>
              <p className="text-gray-500">族谱管理功能正在开发中...</p>
            </div>
          )}

          {currentView === "settings" && (
            <div className="text-center py-12">
              <Settings className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">应用设置</h3>
              <p className="text-gray-500">设置功能正在开发中...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
