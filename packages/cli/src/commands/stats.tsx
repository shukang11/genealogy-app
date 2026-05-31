/**
 * stats command — Show project statistics
 *
 * Loads project data via the Project class and displays colored stats:
 * person count, generation count, relationship count, and per-generation breakdown.
 */

import React, { useEffect, useState } from "react";
import { Text, Box, Newline, Static, useApp } from "ink";
import { Project } from "@genealogy/core";

interface StatsProps {
  args: Record<string, unknown>;
  projectPath: string;
}

interface StatsData {
  projectName: string;
  description: string;
  generationCount: number;
  personCount: number;
  relationshipCount: number;
  generations: Array<{
    num: number;
    name: string;
    personCount: number;
  }>;
}

const Stats: React.FC<StatsProps> = ({ args, projectPath }) => {
  const { exit } = useApp();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const project = new Project(projectPath);

      if (!project.exists()) {
        setError("当前目录不是族谱项目，请先运行 'genealogy init'");
        return;
      }

      const data = project.load();
      const meta = project.getMetadata();

      setStats({
        projectName: meta.name || "未命名",
        description: meta.description || "",
        generationCount: project.getGenerationCount(),
        personCount: project.getPersonCount(),
        relationshipCount: project.getRelationshipCount(),
        generations: data.generations.map((gen) => ({
          num: gen.generationNumber,
          name: gen.generationName,
          personCount: gen.persons.length,
        })),
      });
    } catch (err) {
      setError(
        `数据加载失败: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }, [projectPath]);

  // Exit the Ink app once the command completes
  useEffect(() => {
    if (stats !== null || error !== null) {
      const timer = setTimeout(() => exit(), 0);
      return () => clearTimeout(timer);
    }
  }, [stats, error, exit]);

  if (error) {
    return (
      <Box>
        <Text color="red">错误: {error}</Text>
      </Box>
    );
  }

  if (!stats) {
    return (
      <Box>
        <Text>正在加载项目数据...</Text>
      </Box>
    );
  }

  const genItems = stats.generations.map((gen) => (
    <Box key={`gen-${gen.num}`}>
      <Text>
        {"  "}
        <Text color="blue">世代 {gen.num}</Text>
        <Text>: {gen.personCount} 人 </Text>
        <Text dimColor>({gen.name})</Text>
      </Text>
    </Box>
  ));

  return (
    <Box flexDirection="column">
      <Box>
        <Text bold>项目统计信息</Text>
      </Box>
      <Box>
        <Text dimColor>==============================</Text>
      </Box>
      <Newline />

      <Box>
        <Text bold>项目名称: </Text>
        <Text color="blue">{stats.projectName}</Text>
      </Box>
      {stats.description ? (
        <Box>
          <Text bold>项目描述: </Text>
          <Text>{stats.description}</Text>
        </Box>
      ) : null}
      <Newline />

      <Box>
        <Text bold>世代数量: </Text>
        <Text color="green">{stats.generationCount}</Text>
      </Box>
      <Box>
        <Text bold>人物数量: </Text>
        <Text color="green">{stats.personCount}</Text>
      </Box>
      <Box>
        <Text bold>关系数量: </Text>
        <Text color="green">{stats.relationshipCount}</Text>
      </Box>
      <Newline />

      {stats.generations.length > 0 ? (
        <>
          <Box>
            <Text bold>世代分布:</Text>
          </Box>
          <Static items={genItems}>
            {(item) => item}
          </Static>
        </>
      ) : (
        <Box>
          <Text dimColor>暂无世代数据。请运行 'genealogy generation add' 添加世代。</Text>
        </Box>
      )}
    </Box>
  );
};

export default Stats;
