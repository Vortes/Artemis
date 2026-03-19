import React from "react";
import { Box, Text } from "ink";
import { Colors } from "../lib/colors.js";
import { LeftRow } from "./left-row.js";
import type { TreeStore, TreeNode } from "../lib/tree.js";
import { sortChildren } from "../lib/tree.js";

interface LeftPaneProps {
  treeStore: TreeStore;
  currentNodeId: number;
  cursorIdx: number;
  scrollOffset: number;
  selected: Set<number>;
  isFrozen: boolean;
  doomAncestorId: number | null;
  width: number;
  height: number;
}

export function LeftPane({
  treeStore,
  currentNodeId,
  cursorIdx,
  scrollOffset,
  selected,
  isFrozen,
  doomAncestorId,
  width,
  height,
}: LeftPaneProps) {
  const currentNode = treeStore.nodes.get(currentNodeId);
  if (!currentNode) {
    return (
      <Box width={width} height={height}>
        <Text color={Colors.textMuted}>Empty</Text>
      </Box>
    );
  }

  // Lazy sort
  if (currentNode.needsResort !== false) {
    sortChildren(currentNode, treeStore.nodes);
  }

  const children = currentNode.children;
  const parentSize = currentNode.size;
  const inDoomZone = doomAncestorId !== null;

  // Doom banner
  let bannerHeight = 0;
  let doomBannerName = "";
  if (inDoomZone && doomAncestorId != null) {
    const ancestor = treeStore.nodes.get(doomAncestorId);
    if (ancestor) {
      doomBannerName = ancestor.name;
    }
    bannerHeight = 1;
  }

  const visibleRows = height - bannerHeight;
  const visibleChildren = children.slice(
    scrollOffset,
    scrollOffset + visibleRows
  );

  return (
    <Box width={width} height={height} flexDirection="column">
      {inDoomZone && (
        <Box width={width} height={1}>
          <Text wrap="truncate-end" color={Colors.red}>
            {"\u2715"} Inside queued folder: {doomBannerName} (Space to unqueue parent)
          </Text>
        </Box>
      )}
      {visibleChildren.map((childId, i) => {
        const child = treeStore.nodes.get(childId);
        if (!child) return null;
        const actualIdx = scrollOffset + i;
        return (
          <LeftRow
            key={childId}
            node={child}
            isHighlighted={actualIdx === cursorIdx}
            isSelected={selected.has(childId)}
            isFrozen={isFrozen}
            isDoomed={inDoomZone}
            parentSize={parentSize}
            width={width}
          />
        );
      })}
    </Box>
  );
}
