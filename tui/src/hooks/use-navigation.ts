import { useState, useCallback, useRef } from "react";
import { sortChildren, type TreeStore } from "../lib/tree.js";

export interface UseNavigationResult {
  navStack: number[];
  cursorIdx: number;
  scrollOffset: number;
  drillIn: (nodeId: number) => void;
  jumpTo: (nodeId: number) => void;
  goUp: () => void;
  moveCursor: (delta: number, childCount: number, visibleRows: number) => void;
  setCursorIdx: (idx: number) => void;
  navStackRef: React.RefObject<number[]>;
  cursorRef: React.RefObject<number>;
}

export function useNavigation(treeStore: TreeStore | null): UseNavigationResult {
  const [navStack, setNavStack] = useState<number[]>(() =>
    (treeStore && treeStore.rootId >= 0) ? [treeStore.rootId] : []
  );
  const [cursorIdx, setCursorIdx] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const navStackRef = useRef(navStack);
  const cursorRef = useRef(cursorIdx);
  navStackRef.current = navStack;
  cursorRef.current = cursorIdx;

  const drillIn = useCallback(
    (nodeId: number) => {
      if (!treeStore) return;
      const node = treeStore.nodes.get(nodeId);
      if (!node || !node.isDir || node.children.length === 0) return;
      // Lazy sort
      if (node.needsResort !== false) {
        sortChildren(node, treeStore.nodes);
      }
      setNavStack((prev) => [...prev, nodeId]);
      setCursorIdx(0);
      setScrollOffset(0);
    },
    [treeStore]
  );

  const jumpTo = useCallback(
    (nodeId: number) => {
      if (!treeStore) return;
      const node = treeStore.nodes.get(nodeId);
      if (!node || !node.isDir || node.children.length === 0) return;
      // Build full path from root to this node
      const chain: number[] = [];
      let cur = nodeId;
      while (cur >= 0) {
        chain.push(cur);
        const n = treeStore.nodes.get(cur);
        if (!n || n.parentId < 0) break;
        cur = n.parentId;
      }
      chain.reverse();
      // Ensure all dirs along the path are sorted
      for (const id of chain) {
        const n = treeStore.nodes.get(id);
        if (n && n.needsResort !== false) {
          sortChildren(n, treeStore.nodes);
        }
      }
      setNavStack(chain);
      setCursorIdx(0);
      setScrollOffset(0);
    },
    [treeStore]
  );

  const goUp = useCallback(() => {
    if (!treeStore) return;
    setNavStack((prev) => {
      if (prev.length <= 1) return prev;
      const leaving = prev[prev.length - 1];
      const newStack = prev.slice(0, -1);
      // Find the index of the dir we left in the parent's children
      const parentId = newStack[newStack.length - 1];
      const parent = treeStore.nodes.get(parentId);
      if (parent) {
        if (parent.needsResort !== false) {
          sortChildren(parent, treeStore.nodes);
        }
        const idx = parent.children.indexOf(leaving);
        setCursorIdx(idx >= 0 ? idx : 0);
        setScrollOffset((prevOffset) => Math.min(prevOffset, Math.max(0, idx - 2)));
      } else {
        setCursorIdx(0);
        setScrollOffset(0);
      }
      return newStack;
    });
  }, [treeStore]);

  const moveCursor = useCallback(
    (delta: number, childCount: number, visibleRows: number) => {
      setCursorIdx((prev) => {
        const next = Math.max(0, Math.min(childCount - 1, prev + delta));
        // Adjust scroll
        setScrollOffset((scroll) => {
          if (next < scroll) return next;
          if (next >= scroll + visibleRows) return next - visibleRows + 1;
          return scroll;
        });
        return next;
      });
    },
    []
  );

  // Initialize navStack when treeStore becomes ready
  if (navStack.length === 0 && treeStore && treeStore.rootId >= 0) {
    const root = treeStore.nodes.get(treeStore.rootId);
    if (root) {
      if (root.needsResort !== false) {
        sortChildren(root, treeStore.nodes);
      }
    }
    setNavStack([treeStore.rootId]);
  }

  return {
    navStack,
    cursorIdx,
    scrollOffset,
    drillIn,
    jumpTo,
    goUp,
    moveCursor,
    setCursorIdx,
    navStackRef,
    cursorRef,
  };
}
