import { useState, useEffect, useRef, useCallback } from "react";
import * as readline from "node:readline";
import * as fs from "node:fs/promises";
import { spawnDelete } from "../lib/artemis.js";
import type { TreeStore, TreeNode, DeleteTarget } from "../lib/tree.js";

export interface DeleteProgress {
  current: number;
  total: number;
  path: string;
  freed: number;
}

export interface DeleteResult {
  totalFreed: number;
  deleted: number;
  skipped: number;
}

export type DeletePhase = "idle" | "writing" | "deleting" | "done" | "error" | "interrupted";

export interface DeleteLog {
  path: string;
  reason: string;
  errno?: number;
  message?: string;
}

export interface UseDeleteResult {
  deletePhase: DeletePhase;
  deleteProgress: DeleteProgress | null;
  deleteResult: DeleteResult | null;
  totalFreed: number;
  error: string | null;
  deleteLogs: DeleteLog[];
  startDelete: (targets: DeleteTarget[], scanRoot: string) => void;
  sigintWarning: boolean;
}

/**
 * Remove a node and its entire subtree from the tree, subtracting its size
 * from every ancestor and removing it from its parent's children array.
 * Ancestors are marked needsResort so the UI re-sorts on next render.
 */
function mutateTree(
  nodeId: number,
  nodes: Map<number, TreeNode>,
  pathToNodeId: Map<string, number>
): void {
  const node = nodes.get(nodeId);
  if (!node) return;

  const sizeToRemove = node.size;

  // Walk ancestors and subtract size
  let ancestorId = node.parentId;
  while (ancestorId !== -1) {
    const ancestor = nodes.get(ancestorId);
    if (!ancestor) break;
    ancestor.size = Math.max(0, ancestor.size - sizeToRemove);
    ancestor.needsResort = true;
    ancestorId = ancestor.parentId;
  }

  // Remove from parent's children array
  const parent = nodes.get(node.parentId);
  if (parent) {
    const idx = parent.children.indexOf(nodeId);
    if (idx !== -1) {
      parent.children.splice(idx, 1);
    }
  }

  // Remove the node and its entire subtree from the Map
  const removeSubtree = (id: number) => {
    const n = nodes.get(id);
    if (!n) return;
    if (n.isDir) {
      for (const childId of n.children) {
        removeSubtree(childId);
      }
    }
    nodes.delete(id);
  };
  removeSubtree(nodeId);
}

export function useDelete(treeStore: TreeStore): UseDeleteResult {
  const [deletePhase, setDeletePhase] = useState<DeletePhase>("idle");
  const [deleteProgress, setDeleteProgress] = useState<DeleteProgress | null>(null);
  const [deleteResult, setDeleteResult] = useState<DeleteResult | null>(null);
  const [totalFreed, setTotalFreed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [deleteLogs, setDeleteLogs] = useState<DeleteLog[]>([]);
  const [sigintWarning, setSigintWarning] = useState(false);
  const childRef = useRef<import("node:child_process").ChildProcess | null>(null);
  const sigintCountRef = useRef(0);
  const pathToNodeIdRef = useRef<Map<string, number>>(new Map());

  const startDelete = useCallback(
    (targets: DeleteTarget[], scanRoot: string) => {
      if (targets.length === 0) return;
      setDeletePhase("writing");
      setTotalFreed(0);
      setDeleteResult(null);
      setError(null);
      setDeleteLogs([]);
      setSigintWarning(false);
      sigintCountRef.current = 0;

      // Start a new session in the log file
      const sessionHeader = `\n--- DELETION SESSION START: ${new Date().toISOString()} ---\n`;
      fs.appendFile("artemis-delete.log", sessionHeader).catch(() => {});

      // Build path→nodeId map directly from targets (O(1) per target)
      const pathMap = new Map<string, number>();
      for (const t of targets) {
        pathMap.set(t.path, t.nodeId);
      }
      pathToNodeIdRef.current = pathMap;

      const paths = targets.map((t) => t.path);
      const child = spawnDelete(scanRoot);
      childRef.current = child;

      if (!child.stdout || !child.stdin) {
        setError("Failed to spawn delete process");
        setDeletePhase("error");
        return;
      }

      // Read progress from stdout
      const rl = readline.createInterface({
        input: child.stdout,
        crlfDelay: Infinity,
      });

      rl.on("line", (line) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(line) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = msg.type as string;
        if (type === "delete_progress") {
          const prog: DeleteProgress = {
            current: msg.current as number,
            total: msg.total as number,
            path: msg.path as string,
            freed: msg.freed as number,
          };
          setDeleteProgress(prog);
          setTotalFreed((prev) => prev + prog.freed);

          // Write successful deletion to persistent log file
          const timestamp = new Date().toISOString();
          const logMsg = `[${timestamp}] DELETED: ${prog.path} | FREED: ${prog.freed}\n`;
          fs.appendFile("artemis-delete.log", logMsg).catch(() => {});

          // Real-time tree mutation: remove the deleted node and update ancestors
          const deletedNodeId = pathToNodeIdRef.current.get(prog.path);
          if (deletedNodeId != null) {
            mutateTree(deletedNodeId, treeStore.nodes, pathToNodeIdRef.current);
          }
        } else if (type === "delete_skipped") {
          const logEntry: DeleteLog = {
            path: msg.path as string,
            reason: msg.reason as string,
            errno: msg.errno as number,
            message: msg.message as string,
          };
          setDeleteLogs((prev) => [...prev, logEntry]);

          // Write to persistent log file
          const timestamp = new Date().toISOString();
          const logMsg = `[${timestamp}] SKIPPED: ${logEntry.path} | REASON: ${logEntry.reason} | ERRNO: ${logEntry.errno} | MSG: ${logEntry.message}\n`;
          fs.appendFile("artemis-delete.log", logMsg).catch(() => {});
        } else if (type === "heartbeat") {
          // update current path display
          setDeleteProgress((prev) =>
            prev ? { ...prev, path: msg.current_path as string } : prev
          );
        } else if (type === "delete_done") {
          const result: DeleteResult = {
            totalFreed: msg.totalFreed as number,
            deleted: msg.deleted as number,
            skipped: msg.skipped as number,
          };

          // Log summary
          const logMsg = `--- DELETION SESSION END: ${new Date().toISOString()} ---\n` +
                         `Total Freed: ${result.totalFreed}\n` +
                         `Deleted: ${result.deleted}\n` +
                         `Skipped: ${result.skipped}\n`;
          fs.appendFile("artemis-delete.log", logMsg).catch(() => {});

          setDeleteResult(result);
          setDeletePhase("done");
        }
      });

      child.on("close", (code) => {
        if (code !== 0 && deletePhase !== "done") {
          setDeletePhase("interrupted");
        }
      });

      // Write paths with backpressure
      setDeletePhase("deleting");
      let idx = 0;
      const writeNext = () => {
        while (idx < paths.length) {
          const canContinue = child.stdin!.write(paths[idx] + "\n");
          idx++;
          if (!canContinue) {
            child.stdin!.once("drain", writeNext);
            return;
          }
        }
        child.stdin!.end();
      };
      writeNext();
    },
    [treeStore, deletePhase]
  );

  // SIGINT handling
  useEffect(() => {
    if (deletePhase !== "deleting") return;

    const handler = () => {
      sigintCountRef.current++;
      if (sigintCountRef.current === 1) {
        setSigintWarning(true);
      } else {
        childRef.current?.kill("SIGKILL");
        setDeletePhase("interrupted");
      }
    };

    process.on("SIGINT", handler);
    return () => {
      process.off("SIGINT", handler);
    };
  }, [deletePhase]);

  return {
    deletePhase,
    deleteProgress,
    deleteResult,
    totalFreed,
    error,
    deleteLogs,
    startDelete,
    sigintWarning,
  };
}
