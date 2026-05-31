/**
 * validate command — Validate the genealogy project data
 *
 * Parses project, runs all three validation levels (L1→L2→L3),
 * displays colored results with a summary line.
 */

import React, { useEffect, useState } from "react";
import { Text, Box, useApp } from "ink";
import { Project } from "@genealogy/core";
import { Validator } from "@genealogy/core";
import type { ValidationResult } from "@genealogy/core";
import { parseProject } from "@genealogy/core";
import type { Generation, ProjectData as ParserProjectData } from "@genealogy/core";
import type { ProjectData as ValidatorProjectData, GenerationData } from "@genealogy/core";

interface ValidateProps {
  args: Record<string, unknown>;
  projectPath: string;
}

/** Convert parser's list-based ProjectData to validator's Map-based ProjectData. */
function toValidatorData(parsed: ParserProjectData): ValidatorProjectData {
  const generations = new Map<number, GenerationData>();
  for (const gen of parsed.generations) {
    generations.set(gen.generationNumber, {
      number: gen.generationNumber,
      dirName: `gen${String(gen.generationNumber).padStart(2, "0")}_${gen.generationName}`,
      persons: gen.persons,
      relationships: gen.relationships,
    });
  }
  return {
    projectPath: parsed.projectPath,
    generations,
  };
}

const Validate: React.FC<ValidateProps> = ({ projectPath }) => {
  const { exit } = useApp();
  const [phase, setPhase] = useState<"checking" | "loading" | "done" | "error">("checking");
  const [results, setResults] = useState<ValidationResult[]>([]);
  const [errorMsg, setErrorMsg] = useState("");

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

      setPhase("loading");
      const parsed = parseProject(projectPath);
      const validator = new Validator(toValidatorData(parsed));
      const validationResults = validator.validateProject();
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
          <Text dimColor>L1  Structure ─── Scanning directories</Text>
        </Box>
        <Text dimColor>L2  Integrity ─── Checking person fields</Text>
        <Text dimColor>L3  Relations ─── Crossing references</Text>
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

  // ── Render results ──────────────────────────────────────────────────────

  const errors = results.filter((r) => r.type === "error");
  const warnings = results.filter((r) => r.type === "warning");
  const infos = results.filter((r) => r.type === "info");

  const symbol: Record<ValidationResult["type"], string> = {
    error: "✘",
    warning: "⚠",
    info: "ℹ",
  };
  const color: Record<ValidationResult["type"], string> = {
    error: "red",
    warning: "yellow",
    info: "blue",
  };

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
                <Text color={color[r.type]}>{symbol[r.type]}</Text>{" "}
                <Text color={color[r.type]}>{r.message}</Text>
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
