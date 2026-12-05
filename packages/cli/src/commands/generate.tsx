/**
 * generate command — Generate HTML output from project data
 *
 * Loads project (parse + validate), runs the HTML generator,
 * and displays progress and output file paths.
 */

import React, { useEffect, useState } from "react";
import { Text, Box, useApp } from "ink";
import { resolve, join } from "node:path";
import { Project } from "@genealogy/core";
import { runOutputPlugins } from "@genealogy/core";
import type { OutputPlugin } from "@genealogy/core";
import { HtmlOutputPlugin } from "@genealogy/core";
import { PdfOutputPlugin } from "@genealogy/core";
import { reactRenderer } from "@genealogy/renderer";

interface GenerateProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Generate: React.FC<GenerateProps> = ({ args, projectPath }) => {
  const { exit } = useApp();
  const [phase, setPhase] = useState<"starting" | "parsing" | "generating" | "done" | "error">("starting");
  const [outputPath, setOutputPath] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [stats, setStats] = useState({ persons: 0, generations: 0 });

  const template = (args.template as string) || "default";
  const outputArg = (args.output as string) || "output";

  useEffect(() => {
    try {
      const project = new Project(projectPath);
      if (!project.exists()) {
        setErrorMsg(
          `Project does not exist at: ${projectPath}. No genealogy.yaml found.`,
        );
        setPhase("error");
        return;
      }

      setPhase("parsing");
      // 校验问题不拦生成：validate 是门，generate 是笔。缺父这类数据空白出的成品
      // 里，那些人会落在该世开头，不影响其它世代的可读性。
      const projectData = project.load({ tolerateErrors: true });
      const issues = project.getValidationResults().filter((r) => r.type === "error");
      if (issues.length > 0) {
        console.log(`⚠ 校验有 ${issues.length} 条问题，仍继续生成（先跑 validate 看清单）`);
      }

      setStats({
        persons: project.getPersonCount(),
        generations: project.getGenerationCount(),
      });

      setPhase("generating");
      const resolvedOutput = resolve(projectPath, outputArg);
      const plugins: OutputPlugin[] = [];
      plugins.push(new HtmlOutputPlugin(reactRenderer, template, projectPath));
      if (args.pdf) {
        plugins.push(new PdfOutputPlugin(reactRenderer));
      }
      runOutputPlugins(projectData, plugins, resolvedOutput).then(() => {
        setOutputPath(join(resolvedOutput, "index.html"));
        setPhase("done");
      }).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setPhase("error");
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  }, []);

  // Exit the Ink app once the command completes
  useEffect(() => {
    if (phase === "done" || phase === "error") {
      const timer = setTimeout(() => exit(), 0);
      return () => clearTimeout(timer);
    }
  }, [phase, exit]);

  if (phase === "starting") {
    return <Text>Loading project…</Text>;
  }

  if (phase === "parsing") {
    return (
      <Box flexDirection="column">
        <Text>Project loaded.</Text>
        <Text dimColor>Parsing generations…</Text>
      </Box>
    );
  }

  if (phase === "generating") {
    return (
      <Box flexDirection="column">
        <Text>Processing…</Text>
        <Box marginTop={0}>
          <Text>
            {stats.persons} persons · {stats.generations} generations
          </Text>
        </Box>
      </Box>
    );
  }

  if (phase === "error") {
    return (
      <Box>
        <Text color="red">✘ Error: </Text>
        <Text>{errorMsg}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Text color="green">✔ Generated {template} template</Text>
      <Box marginTop={0}>
        <Text>Output directory: </Text>
        <Text dimColor>{resolve(projectPath, outputArg)}</Text>
      </Box>
      <Box marginTop={0}>
        <Text>Main file: </Text>
        <Text color="green" bold>{outputPath}</Text>
      </Box>
    </Box>
  );
};

export default Generate;
