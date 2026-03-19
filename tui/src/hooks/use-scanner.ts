import { useState, useEffect, useRef, useCallback } from "react";
import * as readline from "node:readline";
import { spawnScan } from "../lib/artemis.js";
import { createTreeStore, insertNode, type TreeStore, type NodeMsg } from "../lib/tree.js";

export type ScanPhase = "scanning" | "done" | "error";

export interface ScanProgress {
  scanned: number;
  files: number;
  path: string;
}

export interface UseScannerResult {
  progress: ScanProgress;
  treeStore: TreeStore;
  scanPhase: ScanPhase;
  error: string | null;
  nodeCount: number;
}

export function useScanner(scanPath: string): UseScannerResult {
  const treeStoreRef = useRef<TreeStore>(createTreeStore(scanPath));
  const [progress, setProgress] = useState<ScanProgress>({ scanned: 0, files: 0, path: "" });
  const [scanPhase, setScanPhase] = useState<ScanPhase>("scanning");
  const [error, setError] = useState<string | null>(null);
  const [nodeCount, setNodeCount] = useState(0);
  const nodeCountRef = useRef(0);

  useEffect(() => {
    const child = spawnScan(scanPath);
    let gotDone = false;

    if (!child.stdout) {
      setError("Failed to spawn scanner");
      setScanPhase("error");
      return;
    }

    const rl = readline.createInterface({
      input: child.stdout,
      crlfDelay: Infinity,
    });

    let linesSinceYield = 0;

    const processLine = (line: string) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return; // drop malformed
      }

      const type = msg.type as string;

      if (type === "progress") {
        setProgress({
          scanned: msg.scanned as number,
          files: msg.files as number,
          path: msg.path as string,
        });
      } else if (type === "node") {
        insertNode(treeStoreRef.current, msg as unknown as NodeMsg);
        nodeCountRef.current++;
        linesSinceYield++;

        if (linesSinceYield >= 10000) {
          linesSinceYield = 0;
          setNodeCount(nodeCountRef.current);
        }
      } else if (type === "cleanup") {
        // Acknowledged, no action needed
      } else if (type === "done") {
        gotDone = true;
        setNodeCount(nodeCountRef.current);
        setScanPhase("done");
      }
    };

    rl.on("line", processLine);

    child.on("close", (code) => {
      if (!gotDone) {
        if (code === 42) {
          setError("Permission denied. Full Disk Access required.");
        } else {
          setError(`Scan failed with exit code ${code}`);
        }
        setScanPhase("error");
      }
    });

    return () => {
      rl.close();
      child.kill();
    };
  }, [scanPath]);

  return {
    progress,
    treeStore: treeStoreRef.current,
    scanPhase,
    error,
    nodeCount,
  };
}
