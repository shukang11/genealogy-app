/**
 * Genealogy CLI — Root Ink <App> component
 *
 * Routes commands to the appropriate Ink component.
 */

import React from "react";
import { Text, Box } from "ink";
import Init from "./commands/init";
import GenerationAdd from "./commands/generation-add";
import Validate from "./commands/validate";
import Generate from "./commands/generate";
import Serve from "./commands/serve";
import Id from "./commands/id";
import Template from "./commands/template";
import Stats from "./commands/stats";
import Dev from "./commands/dev";

export interface AppProps {
  command: string;
  args: Record<string, unknown>;
  projectPath: string;
}

const UnknownCommand: React.FC<{ command: string }> = ({ command }) => (
  <Box>
    <Text color="red">Unknown command: </Text>
    <Text>{command}</Text>
  </Box>
);

const App: React.FC<AppProps> = ({ command, args, projectPath }) => {
  switch (command) {
    case "init":
      return <Init args={args} projectPath={projectPath} />;
    case "generation-add":
      return <GenerationAdd args={args} projectPath={projectPath} />;
    case "validate":
      return <Validate args={args} projectPath={projectPath} />;
    case "generate":
      return <Generate args={args} projectPath={projectPath} />;
    case "serve":
      return <Serve args={args} projectPath={projectPath} />;
    case "id":
      return <Id args={args} projectPath={projectPath} />;
    case "template":
      return <Template args={args} projectPath={projectPath} />;
    case "stats":
      return <Stats args={args} projectPath={projectPath} />;
    case "dev":
      return <Dev args={args} projectPath={projectPath} />;
    default:
      return <UnknownCommand command={command} />;
  }
};

export default App;
