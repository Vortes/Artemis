import React from "react";
import { render } from "ink";
import meow from "meow";
import { checkAccess } from "./lib/artemis.js";
import { App } from "./app.js";

const cli = meow(
  `
  Usage
    $ art [path]

  Options
    --help  Show this help

  Examples
    $ art /tmp
    $ art ~/Projects
`,
  {
    importMeta: import.meta,
    flags: {},
  }
);

const scanPath = cli.input[0] || "/System/Volumes/Data";

// Launch gate: synchronous permission check
const exitCode = checkAccess(scanPath);

if (exitCode === 42) {
  process.stderr.write(
    "Artemis requires Full Disk Access. Please grant it in System Settings > Privacy & Security > Full Disk Access, then relaunch.\n"
  );
  process.exit(42);
} else if (exitCode === 2) {
  process.stderr.write(`Permission denied for path: ${scanPath}\n`);
  process.exit(2);
} else if (exitCode !== 0) {
  process.stderr.write(`Error: Cannot access path: ${scanPath} (exit code ${exitCode})\n`);
  process.exit(1);
}

render(<App path={scanPath} />);
