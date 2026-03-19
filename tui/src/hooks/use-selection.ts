import { useState, useCallback, useMemo, useRef } from "react";
import type { TreeStore } from "../lib/tree.js";

export interface UseSelectionResult {
  selected: Set<number>;
  toggleSelection: (nodeId: number) => void;
  removeSelection: (nodeId: number) => void;
  clearSelection: () => void;
  selectedCount: number;
  totalSelectedSize: number;
  selectedRef: React.RefObject<Set<number>>;
}

export function useSelection(treeStore: TreeStore | null): UseSelectionResult {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const toggleSelection = useCallback((nodeId: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const removeSelection = useCallback((nodeId: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(nodeId);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
  }, []);

  const selectedCount = selected.size;

  const totalSelectedSize = useMemo(() => {
    if (!treeStore) return 0;
    let total = 0;
    for (const id of selected) {
      const node = treeStore.nodes.get(id);
      if (node) total += node.size;
    }
    return total;
  }, [selected, treeStore]);

  return {
    selected,
    toggleSelection,
    removeSelection,
    clearSelection,
    selectedCount,
    totalSelectedSize,
    selectedRef,
  };
}
