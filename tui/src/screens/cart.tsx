import React, { useState, useCallback } from "react";
import { Box, Text, useInput } from "ink";
import { Colors } from "../lib/colors.js";
import { fmtSize } from "../lib/format.js";
import { reconstructPath, deduplicateSelections, type TreeStore, type DeleteTarget } from "../lib/tree.js";

interface CartScreenProps {
  treeStore: TreeStore;
  selected: Set<number>;
  onRemove: (nodeId: number) => void;
  onBack: () => void;
  onDelete: (targets: DeleteTarget[]) => void;
  totalSelectedSize: number;
}

export function CartScreen({
  treeStore,
  selected,
  onRemove,
  onBack,
  onDelete,
  totalSelectedSize,
}: CartScreenProps) {
  const [cursorIdx, setCursorIdx] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const items = Array.from(selected);

  useInput(
    useCallback(
      (input: string, key: import("ink").Key) => {
        if (confirming) {
          if (input === "y" || input === "Y") {
            const targets = deduplicateSelections(selected, treeStore.nodes, treeStore.scanRoot);
            onDelete(targets);
          } else {
            setConfirming(false);
          }
          return;
        }

        if (key.upArrow || input === "k") {
          setCursorIdx((p) => Math.max(0, p - 1));
        } else if (key.downArrow || input === "j") {
          setCursorIdx((p) => Math.min(items.length - 1, p + 1));
        } else if (input === " " || key.backspace) {
          if (items[cursorIdx] != null) {
            onRemove(items[cursorIdx]);
            setCursorIdx((p) => Math.min(p, Math.max(0, items.length - 2)));
          }
        } else if (key.escape) {
          onBack();
        } else if (input === "D" || input === "d" || key.return) {
          if (items.length > 0) {
            setConfirming(true);
          }
        }
      },
      [confirming, items, cursorIdx, selected, treeStore, onRemove, onBack, onDelete]
    )
  );

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text color={Colors.textMuted} bold>
          ARTEMIS
        </Text>
        <Text color={Colors.red}> {" \u2500 CART"}</Text>
      </Box>

      {items.length === 0 ? (
        <Text color={Colors.textMuted}>Cart is empty. Press Escape to go back.</Text>
      ) : (
        <>
          {items.map((nodeId, i) => {
            const node = treeStore.nodes.get(nodeId);
            if (!node) return null;
            const fullPath = reconstructPath(nodeId, treeStore.nodes, treeStore.scanRoot);
            const isHighlighted = i === cursorIdx;
            return (
              <Box key={nodeId} width="100%" height={1}>
                <Text
                  wrap="truncate-end"
                  color={isHighlighted ? Colors.red : Colors.textDim}
                  bold={isHighlighted}
                  backgroundColor={isHighlighted ? Colors.bgSelected : undefined}
                >
                  {isHighlighted ? "\u25B8 " : "  "}
                  {fullPath}
                  {"  "}
                  {fmtSize(node.size)}
                </Text>
              </Box>
            );
          })}

          <Box marginTop={1}>
            <Text color={Colors.textMuted}>
              Total: <Text color={Colors.yellow}>{fmtSize(totalSelectedSize)}</Text>
              {"  "}({items.length} items)
            </Text>
          </Box>

          <Box marginTop={1}>
            <Text color={Colors.textMuted}>
              Space/Backspace remove  D/Enter delete  Escape back
            </Text>
          </Box>
        </>
      )}

      {confirming && (
        <Box marginTop={1} borderStyle="single" borderColor={Colors.red} paddingX={2}>
          <Text color={Colors.red} bold>
            {"\u26A0"} Delete {items.length} items and permanently free{" "}
            {fmtSize(totalSelectedSize)}? [y/N]
          </Text>
        </Box>
      )}
    </Box>
  );
}
