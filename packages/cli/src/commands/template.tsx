/**
 * template command — Template management
 *
 * Supports --init <gen> to create a TOML template file for the given
 * generation number inside the project directory.
 */

import React, { useEffect, useState } from "react";
import { Text, Box, useApp } from "ink";
import { join } from "node:path";

interface TemplateProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Template: React.FC<TemplateProps> = ({ args, projectPath }) => {
  const [phase, setPhase] = useState<"idle" | "creating" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [genDir, setGenDir] = useState("");
  const [genNum, setGenNum] = useState(0);

  const { exit } = useApp();

  const initGen = args.init as string | undefined;

  useEffect(() => {
    if (!initGen) {
      // No --init provided, nothing to do (show usage later)
      return;
    }

    try {
      setPhase("creating");
      const generationNum = parseInt(initGen, 10);
      if (isNaN(generationNum) || generationNum < 1) {
        setErrorMsg(`Invalid generation number: "${initGen}". Must be a positive integer.`);
        setPhase("error");
        return;
      }

      setGenNum(generationNum);
      const padded = String(generationNum).padStart(2, "0");
      const dir = join(projectPath, `gen${padded}_第${generationNum}世`);
      setGenDir(dir);

      // 单文件布局：直接往 family.toml 追加一段可直接编辑的 [[g]] 骨架
    const familyPath = join(dir, "family.toml");
    const snippet = [
      "",
      "[[g]]",
      `n = ${generationNum}`,
      `name = "第${generationNum}世"`,
      "p = [",
      `  { id = "${generationNum}-001", name = "某人", sex = "m" },`,
      "]",
      "",
    ].join("\n");
    writeFileSync(familyPath, readFileSync(familyPath, "utf8") + snippet, "utf8");
      setPhase("done");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  }, []);

  // Exit the Ink app once the command completes
  useEffect(() => {
    if (phase === "done" || phase === "error" || (phase === "idle" && !initGen)) {
      const timer = setTimeout(() => exit(), 0);
      return () => clearTimeout(timer);
    }
  }, [phase, exit, initGen]);

  if (phase === "idle" && !initGen) {
    return (
      <Box flexDirection="column">
        <Text>Usage: genealogy template --init &lt;generation&gt;</Text>
        <Text dimColor>Creates a TOML template for the given generation.</Text>
        <Box marginTop={1}>
          <Text>Example: </Text>
          <Text dimColor>genealogy template --init 1</Text>
        </Box>
      </Box>
    );
  }

  if (phase === "creating") {
    return (
      <Box>
        <Text>Creating template for generation {genNum}…</Text>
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
      <Text color="green">✔ Template created</Text>
      <Box marginTop={0}>
        <Text>Generation: </Text>
        <Text>{genNum}</Text>
      </Box>
      <Box marginTop={0}>
        <Text>Directory: </Text>
        <Text dimColor>{genDir}</Text>
      </Box>
      <Box marginTop={0}>
        <Text>File: </Text>
        <Text color="green">{join(genDir, "persons.toml")}</Text>
      </Box>
    </Box>
  );
};

export default Template;
