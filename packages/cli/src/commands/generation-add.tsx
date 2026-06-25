/**
 * generation add command — Add a generation to the project
 *
 * Creates a genNN_name directory with an annotated persons.toml template.
 * Uses the Project class from core.
 */

import React, { useEffect } from "react";
import { Text, Box, useApp } from "ink";
import { Project } from "@genealogy/core";

interface GenerationAddProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const GenerationAdd: React.FC<GenerationAddProps> = ({ args, projectPath }) => {
  const { exit } = useApp();
  const numberStr = (args.number as string) || "";
  const genName = (args.name as string) || "";
  const character = (args.character as string) || "";

  // Auto-exit after rendering — generation add is a one-shot command
  useEffect(() => {
    exit();
  }, [exit]);

  // Validate generation number
  const generationNum = parseInt(numberStr, 10);
  if (isNaN(generationNum) || generationNum < 1) {
    return (
      <Box>
        <Text color="red">错误: 世代序号必须是大于 0 的整数，收到: "{numberStr}"</Text>
      </Box>
    );
  }

  // Check project exists
  const project = new Project(projectPath);
  if (!project.exists()) {
    return (
      <Box>
        <Text color="red">错误: 当前目录不是族谱项目，请先运行 'genealogy init'</Text>
      </Box>
    );
  }

  const success = project.addTomlGeneration(generationNum, genName, character);

  if (!success) {
    const genDirName = `gen${String(generationNum).padStart(2, "0")}_${genName || `第${generationNum}世`}`;
    return (
      <Box>
        <Text color="yellow">警告: 世代 {generationNum} 已存在 ({genDirName}/)</Text>
      </Box>
    );
  }

  const genDirName = `gen${String(generationNum).padStart(2, "0")}_${genName || `第${generationNum}世`}`;

  return (
    <Box flexDirection="column">
      <Box>
        <Text color="green">✓ 世代 {generationNum} 创建成功!</Text>
      </Box>
      <Box>
        <Text>目录: {genDirName}/</Text>
      </Box>
      <Box>
        <Text>请编辑以下文件:</Text>
      </Box>
      <Box>
        <Text color="blue">  - {genDirName}/persons.toml</Text>
      </Box>
      <Box>
        <Text color="blue">  - {genDirName}/resources/ (添加照片等资源)</Text>
      </Box>
    </Box>
  );
};

export default GenerationAdd;
