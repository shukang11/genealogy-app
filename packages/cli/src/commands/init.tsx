/**
 * init command — Initialize a genealogy project
 *
 * Creates project directory, genealogy.yaml config, and a first-generation
 * template (gen01) with annotated persons.toml.
 *
 * Uses the Project class from core to perform all I/O.
 */

import React, { useEffect } from "react";
import { Text, Box, Newline, useApp } from "ink";
import { buildFullPath, isValidProjectName } from "../utils/init-helpers";
import { Project } from "@genealogy/core";

interface InitProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Init: React.FC<InitProps> = ({ args, projectPath }) => {
  const { exit } = useApp();
  const projectName = (args.name as string) || "";
  const description = (args.description as string) || "";

  // Auto-exit after rendering — init is a one-shot command
  useEffect(() => {
    exit();
  }, [exit]);

  // Validate project name
  if (!isValidProjectName(projectName)) {
    return (
      <Box>
        <Text color="red">错误: 项目名称不能为空</Text>
      </Box>
    );
  }

  const fullPath = buildFullPath(projectPath, projectName);
  const project = new Project(fullPath);

  const created = project.createProject(projectName.trim(), description.trim());

  if (!created) {
    // Directory already exists or creation failed
    if (project.exists()) {
      return (
        <Box>
          <Text color="red">错误: 目录 '{projectName}' 已存在</Text>
        </Box>
      );
    }
    return (
      <Box>
        <Text color="red">错误: 项目创建失败</Text>
      </Box>
    );
  }

  // Success output
  return (
    <Box flexDirection="column">
      <Box>
        <Text color="green">✓ 项目 '{projectName}' 创建成功!</Text>
      </Box>
      <Box>
        <Text>项目路径: {fullPath}</Text>
      </Box>
      <Box>
        <Text>数据格式: TOML</Text>
      </Box>
      <Newline />
      <Box>
        <Text bold>下一步操作:</Text>
      </Box>
      <Box>
        <Text color="blue">  cd {projectName}</Text>
      </Box>
      <Box>
        <Text color="blue">  genealogy generation add 1</Text>
      </Box>
      <Box>
        <Text color="blue">  genealogy template --init gen01</Text>
      </Box>
      <Box>
        <Text color="blue">  genealogy validate</Text>
      </Box>
      <Box>
        <Text color="blue">  genealogy generate</Text>
      </Box>
    </Box>
  );
};

export default Init;
