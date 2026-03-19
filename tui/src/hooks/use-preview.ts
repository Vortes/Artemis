import { useState, useCallback, useMemo } from "react";
import type { TreeStore } from "../lib/tree.js";
import { sortChildren } from "../lib/tree.js";

export interface WaterfallLine {
  nodeId: number;
  name: string;
  size: number;
  isDir: boolean;
  depth: number;
  isSummary: boolean;
  summaryCount?: number;
  summarySize?: number;
  parentSize: number;
}

export interface UsePreviewResult {
  previewDepth: number;
  waterfallLines: WaterfallLine[];
  increaseDepth: () => void;
  decreaseDepth: () => void;
  resetDepth: () => void;
}

function buildWaterfallLines(
  nodeId: number,
  availableRows: number,
  maxDepth: number,
  nodes: Map<number, import("../lib/tree.js").TreeNode>,
  currentDepth: number = 0
): WaterfallLine[] {
  if (availableRows <= 0 || currentDepth >= maxDepth) return [];

  const node = nodes.get(nodeId);
  if (!node || !node.isDir || node.children.length === 0) return [];

  // Lazy sort
  if (node.needsResort !== false) {
    sortChildren(node, nodes);
  }

  const children = node.children;
  const parentSize = node.size || 1;
  const lines: WaterfallLine[] = [];
  let remainingRows = availableRows;

  // Calculate row allocation for each child
  const allocations: number[] = [];
  let totalAllocated = 0;

  for (let i = 0; i < children.length && totalAllocated < availableRows; i++) {
    const child = nodes.get(children[i]);
    if (!child) continue;
    const proportion = child.size / parentSize;
    const rows = Math.max(1, Math.round(proportion * availableRows));
    allocations.push(rows);
    totalAllocated += rows;
  }

  // How many children we can show
  const maxVisible = allocations.length;
  let shown = 0;

  for (let i = 0; i < maxVisible && remainingRows > 0; i++) {
    const childId = children[i];
    const child = nodes.get(childId);
    if (!child) continue;

    // Reserve 1 row for summary if needed
    if (i < maxVisible - 1 && remainingRows <= 1 && children.length > maxVisible) {
      break;
    }

    const rowsForThis = Math.min(allocations[i], remainingRows);
    lines.push({
      nodeId: childId,
      name: child.name,
      size: child.size,
      isDir: child.isDir,
      depth: currentDepth,
      isSummary: false,
      parentSize,
    });
    remainingRows--;
    shown++;

    // Recurse into dirs if they have more than 1 row allocated
    if (child.isDir && rowsForThis > 1 && currentDepth + 1 < maxDepth) {
      const subLines = buildWaterfallLines(
        childId,
        rowsForThis - 1,
        maxDepth,
        nodes,
        currentDepth + 1
      );
      for (const sl of subLines) {
        if (remainingRows <= 0) break;
        lines.push(sl);
        remainingRows--;
      }
    }
  }

  // Summary line for remaining children
  if (shown < children.length) {
    const remaining = children.length - shown;
    let remainingSize = 0;
    for (let i = shown; i < children.length; i++) {
      const child = nodes.get(children[i]);
      if (child) remainingSize += child.size;
    }
    if (remainingRows > 0) {
      lines.push({
        nodeId: -1,
        name: `\u2026 ${remaining} more`,
        size: remainingSize,
        isDir: false,
        depth: currentDepth,
        isSummary: true,
        summaryCount: remaining,
        summarySize: remainingSize,
        parentSize,
      });
    }
  }

  return lines;
}

export function usePreview(
  highlightedId: number | null,
  treeStore: TreeStore,
  availableRows: number
): UsePreviewResult {
  const [previewDepth, setPreviewDepth] = useState(2);

  const increaseDepth = useCallback(() => {
    setPreviewDepth((d) => Math.min(5, d + 1));
  }, []);

  const decreaseDepth = useCallback(() => {
    setPreviewDepth((d) => Math.max(2, d - 1));
  }, []);

  const resetDepth = useCallback(() => {
    setPreviewDepth(2);
  }, []);

  const waterfallLines = useMemo(() => {
    if (highlightedId == null) return [];
    const node = treeStore.nodes.get(highlightedId);
    if (!node || !node.isDir) return [];
    return buildWaterfallLines(
      highlightedId,
      availableRows,
      previewDepth,
      treeStore.nodes
    );
  }, [highlightedId, previewDepth, treeStore, availableRows]);

  return { previewDepth, waterfallLines, increaseDepth, decreaseDepth, resetDepth };
}
