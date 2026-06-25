/**
 * id command — Create or parse genealogy IDs
 *
 * Sub-commands (via positional arg or option detection):
 *   id create  — generate an ID from components
 *   id parse   — break an ID string into components
 *
 * Uses IDManager static methods from core.
 */

import React, { useEffect } from "react";
import { Text, Box, Newline, useApp } from "ink";
import { detectIdMode, parseIdCreateParams, parseIdParseParams } from "../utils/id-helpers";
import { IDManager } from "@genealogy/core";

interface IdProps {
  args: Record<string, unknown> & { _?: string[] };
  projectPath: string;
}

const Id: React.FC<IdProps> = ({ args, projectPath }) => {
  const { exit } = useApp();

  // Auto-exit after rendering — id is a one-shot command
  useEffect(() => {
    exit();
  }, [exit]);
  // ── Determine mode ────────────────────────────────────────────────────
  const mode = detectIdMode(args);

  // ── Create mode ──────────────────────────────────────────────────────
  if (mode === "create") {
    const generation = parseInt((args.generation as string) || "0", 10);
    const name = (args.name as string) || "";
    const suffix = (args.suffix as string) || "001";
    const format = (args.format as string) === "old" ? "old" : "new";

    if (!generation || !name) {
      return (
        <Box flexDirection="column">
          <Box>
            <Text color="red">错误: 创建 ID 需要 --generation 和 --name 参数</Text>
          </Box>
          <Box>
            <Text>用法: genealogy id create --generation &lt;gen&gt; --name &lt;name&gt; [--suffix &lt;suffix&gt;] [--format old|new]</Text>
          </Box>
        </Box>
      );
    }

    const personId = IDManager.generateId(generation, name, suffix, format);

    return (
      <Box flexDirection="column">
        <Box>
          <Text color="green">✓ ID 生成成功</Text>
        </Box>
        <Newline />
        <Box>
          <Text bold>ID: </Text>
          <Text color="blue">{personId}</Text>
        </Box>
        <Newline />
        <Box>
          <Text>世代: {generation}</Text>
        </Box>
        <Box>
          <Text>姓名: {name}</Text>
        </Box>
        <Box>
          <Text>后缀: {suffix}</Text>
        </Box>
        <Box>
          <Text>格式: {format === "new" ? "新格式 (genXX_name_XXX)" : "旧格式 (geneal_XX_name_XXX)"}</Text>
        </Box>
      </Box>
    );
  }
  if (mode === "parse") {
    // ── Parse mode ───────────────────────────────────────────────────────
    const idStr = (args.id as string) || args._?.[1] || "";

    if (!idStr) {
      return (
        <Box flexDirection="column">
          <Box>
            <Text color="red">错误: 解析 ID 需要 --id 参数</Text>
          </Box>
          <Box>
            <Text>用法: genealogy id parse &lt;id&gt;</Text>
          </Box>
        </Box>
      );
    }

    const parsed = IDManager.parseId(idStr);

    if (!parsed) {
      return (
        <Box>
          <Text color="red">错误: ID 格式无效 — "{idStr}"</Text>
        </Box>
      );
    }

    return (
      <Box flexDirection="column">
        <Box>
          <Text color="green">✓ ID 解析成功</Text>
        </Box>
        <Newline />
        <Box>
          <Text bold>输入 ID: </Text>
          <Text color="blue">{idStr}</Text>
        </Box>
        <Newline />
        <Box>
          <Text>世代序号: </Text>
          <Text color="blue">{parsed.generation}</Text>
        </Box>
        <Box>
          <Text>人物姓名: </Text>
          <Text color="blue">{parsed.name}</Text>
        </Box>
        <Box>
          <Text>ID 后缀: </Text>
          <Text color="blue">{parsed.suffix}</Text>
        </Box>
        <Box>
          <Text>格式类型: </Text>
          <Text color="blue">{parsed.format === "new" ? "新格式" : "旧格式"}</Text>
        </Box>
      </Box>
    );
  }
  // mode === "help" falls through to the help JSX below
  // ── Help / unknown ───────────────────────────────────────────────────
  return (
    <Box flexDirection="column">
      <Box>
        <Text bold>族谱 ID 管理工具</Text>
      </Box>
      <Newline />
      <Box>
        <Text color="blue">创建 ID:</Text>
      </Box>
      <Box>
        <Text>  genealogy id create --generation &lt;gen&gt; --name &lt;name&gt; [--suffix &lt;001&gt;] [--format old|new]</Text>
      </Box>
      <Newline />
      <Box>
        <Text color="blue">解析 ID:</Text>
      </Box>
      <Box>
        <Text>  genealogy id parse &lt;id&gt;</Text>
      </Box>
    </Box>
  );
};

export default Id;
