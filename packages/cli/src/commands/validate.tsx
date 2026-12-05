/**
 * validate command — Validate the genealogy project data
 *
 * Parses project, runs all three validation levels (L1→L2→L3),
 * displays colored results with a summary line.
 */

import React, { useEffect, useState } from "react";
import { Text, Box, useApp } from "ink";
import { hasFamilyFile, loadProject } from "@genealogy/core";
import type { ValidationResult } from "@genealogy/core";
import { classifyResults, RESULT_SYMBOLS, RESULT_COLORS } from "../utils/validate-helpers";

interface ValidateProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Validate: React.FC<ValidateProps> = ({ projectPath }) => {
  const { exit } = useApp();
  const [phase, setPhase] = useState<"checking" | "loading" | "done" | "error">("checking");
  const [results, setResults] = useState<ValidationResult[]>([]);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    try {
      if (!hasFamilyFile(projectPath)) {
        setErrorMsg(
          `${projectPath} 里没有 family.toml。旧布局请先转换：bun run packages/core/scripts/to-family.ts ${projectPath} --write`,
        );
        setPhase("error");
        return;
      }

      setPhase("loading");
      const { issues } = loadProject(projectPath);
      // 5 条规则的结果映射成既有展示形状（error / warning + 人名提示）
      const validationResults: ValidationResult[] = issues.map((issue, i) => ({
        level: 1,
        type: issue.level,
        message: issue.message,
        path: issue.id,
      }));
      setResults(validationResults);
      setPhase("done");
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

  if (phase === "checking") {
    return <Text>Checking project…</Text>;
  }

  if (phase === "loading") {
    return (
      <Box flexDirection="column">
        <Text>Project found. Running validators…</Text>
        <Box marginTop={1}>
          <Text dimColor>检查 family.toml ─── 结构、引用、挂靠、父链、婚配</Text>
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

  const { errors, warnings, infos } = classifyResults(results);

  return (
    <Box flexDirection="column">
      {results.length === 0 ? (
        <Box flexDirection="column">
          <Text color="green">✔ All validations passed!</Text>
          <Text dimColor>No errors, warnings, or info messages.</Text>
        </Box>
      ) : (
        <Box flexDirection="column">
          {results.map((r, i) => (
            <Box key={i}>
              <Text>
                <Text color={RESULT_COLORS[r.type]}>{RESULT_SYMBOLS[r.type]}</Text>{" "}
                <Text color={RESULT_COLORS[r.type]}>{r.message}</Text>
                {r.path ? (
                  <Text dimColor> ({r.path})</Text>
                ) : null}
              </Text>
            </Box>
          ))}
          <Box marginTop={1}>
            <Text>
              ───────────────────
            </Text>
          </Box>
          <Box marginTop={0}>
            <Text>
              Summary:{" "}
              <Text color="red">{errors.length} error{errors.length !== 1 ? "s" : ""}</Text>
              {", "}
              <Text color="yellow">{warnings.length} warning{warnings.length !== 1 ? "s" : ""}</Text>
              {", "}
              <Text color="blue">{infos.length} info{infos.length !== 1 ? "s" : ""}</Text>
            </Text>
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default Validate;
