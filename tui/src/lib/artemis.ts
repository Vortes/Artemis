import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

function findBinary(): string {
  // Try next to the tui directory (project root)
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(thisDir, "..", "..", "..", "artemis"),
    path.resolve(thisDir, "..", "..", "artemis"),
    path.resolve(process.cwd(), "artemis"),
    path.resolve(process.cwd(), "..", "artemis"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  // Fallback: assume it's on PATH
  return "artemis";
}

const BINARY = findBinary();

export function checkAccess(scanPath: string): number {
  try {
    execFileSync(BINARY, ["check", scanPath], { stdio: "ignore" });
    return 0;
  } catch (err: unknown) {
    const e = err as { status?: number };
    return e.status ?? 1;
  }
}

export function spawnScan(scanPath: string): ChildProcess {
  return spawn(BINARY, ["scan", scanPath], {
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function spawnDelete(scanRoot: string): ChildProcess {
  return spawn(BINARY, ["delete", scanRoot], {
    stdio: ["pipe", "pipe", "pipe"],
  });
}
