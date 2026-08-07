/**
 * serve command — Start the web server
 *
 * Starts the Hono development server to browse the genealogy project.
 * Displays the project name and server URL in colored text.
 */

import React, { useEffect, useState } from "react";
import { Text, Box } from "ink";
import { startServer } from "@genealogy/web";

interface ServeProps {
  args: Record<string, unknown>;
  projectPath: string;
}

const Serve: React.FC<ServeProps> = ({ args, projectPath }) => {
  const [phase, setPhase] = useState<"starting" | "running" | "error">("starting");
  const [errorMsg, setErrorMsg] = useState("");
  const [url, setUrl] = useState("");

  const requestedPort = args.port !== undefined && args.port !== null
    ? Number(args.port)
    : 3000;
  const port = Number.isNaN(requestedPort) ? 3000 : requestedPort;

  useEffect(() => {
    try {
      const actualPort = startServer(projectPath, port);
      setUrl(`http://localhost:${actualPort}`);
      setPhase("running");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  }, []);

  if (phase === "starting") {
    return <Text>Starting server…</Text>;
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
      <Box>
        <Text color="green">✔ Server running </Text>
        <Text dimColor>Press Ctrl+C to stop</Text>
      </Box>
      <Box marginTop={1}>
        <Text>URL: </Text>
        <Text color="cyan" bold underline>
          {url}
        </Text>
      </Box>
    </Box>
  );
};

export default Serve;
