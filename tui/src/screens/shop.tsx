import React, { useState } from "react";
import { execSync } from "child_process";
import { Box, Text, useInput, type Key } from "ink";
import { TitleBar } from "../components/title-bar.js";
import { Breadcrumb } from "../components/breadcrumb.js";
import { LeftPane } from "../components/left-pane.js";
import { RightPane } from "../components/right-pane.js";
import { StatusBar } from "../components/status-bar.js";
import { Colors } from "../lib/colors.js";
import type { TreeStore } from "../lib/tree.js";
import { findQueuedAncestor, sortChildren, reconstructPath } from "../lib/tree.js";
import { useNavigation } from "../hooks/use-navigation.js";
import { useSelection } from "../hooks/use-selection.js";
import { usePreview } from "../hooks/use-preview.js";
import { useReach } from "../hooks/use-reach.js";
import { useTerminalSize } from "../hooks/use-terminal-size.js";

interface ShopScreenProps {
  treeStore: TreeStore;
  nav: ReturnType<typeof useNavigation>;
  selection: ReturnType<typeof useSelection>;
  onOpenCart: () => void;
  onQuit: () => void;
}

export function ShopScreen({ treeStore, nav, selection, onOpenCart, onQuit }: ShopScreenProps) {
  const { columns, rows } = useTerminalSize();
  const reach = useReach();
  const [showingPath, setShowingPath] = useState<number | null>(null);
  const [flashMsg, setFlashMsg] = useState<string | null>(null);

  const getTargetNodeId = (s: typeof stateRef.current): number | null => {
    if (s.reach.reaching) {
      return s.reach.getReachedNodeId(s.waterfallLines) ?? null;
    }
    return s.highlightedId;
  };

  const openInFinder = (nodeId: number) => {
    const path = reconstructPath(nodeId, treeStore.nodes, treeStore.scanRoot);
    const node = treeStore.nodes.get(nodeId);
    try {
      if (node?.isDir) {
        execSync(`open ${JSON.stringify(path)}`);
      } else {
        execSync(`open -R ${JSON.stringify(path)}`);
      }
    } catch {}
  };

  const copyPath = (nodeId: number) => {
    const path = reconstructPath(nodeId, treeStore.nodes, treeStore.scanRoot);
    try {
      execSync(`printf '%s' ${JSON.stringify(path)} | pbcopy`);
      setFlashMsg("copied!");
      setTimeout(() => setFlashMsg(null), 1500);
    } catch {}
  };

  // Current directory
  const currentNodeId = nav.navStack[nav.navStack.length - 1];
  const currentNode = currentNodeId != null ? treeStore.nodes.get(currentNodeId) : null;

  // Ensure sorted
  if (currentNode && currentNode.needsResort !== false) {
    sortChildren(currentNode, treeStore.nodes);
  }

  const children = currentNode?.children ?? [];
  const highlightedId = children.length > 0 ? children[nav.cursorIdx] ?? null : null;
  const highlightedNode = highlightedId != null ? treeStore.nodes.get(highlightedId) ?? null : null;

  // Layout: breadcrumb(1) + sep(1) + panes + sep(1) + status(1) = rows
  const chromeHeight = 4;
  const paneHeight = Math.max(1, rows - chromeHeight);
  const separatorWidth = 1;
  const leftWidth = Math.floor((columns - separatorWidth) * 0.52);
  const rightWidth = columns - leftWidth - separatorWidth;

  const { previewDepth, waterfallLines, increaseDepth, decreaseDepth, resetDepth } =
    usePreview(highlightedId, treeStore, paneHeight);

  // Doom zone
  const doomAncestorId = findQueuedAncestor(nav.navStack, selection.selected);

  // Store refs for useInput
  const stateRef = React.useRef({
    nav,
    selection,
    reach,
    children,
    highlightedId,
    doomAncestorId,
    waterfallLines,
    paneHeight,
    showingPath,
  });
  stateRef.current = {
    nav,
    selection,
    reach,
    children,
    highlightedId,
    doomAncestorId,
    waterfallLines,
    paneHeight,
    showingPath,
  };

  // Input handling
  useInput(
    React.useCallback(
      (input: string, key: Key) => {
        const s = stateRef.current;
        const { nav: n, selection: sel, reach: r } = s;

        // Path overlay: any key dismisses
        if (s.showingPath != null) {
          setShowingPath(null);
          return;
        }

        if (r.reaching) {
          // Reach mode
          if (key.upArrow || input === "k") {
            r.moveReachCursor(-1, s.waterfallLines);
          } else if (key.downArrow || input === "j") {
            r.moveReachCursor(1, s.waterfallLines);
          } else if (input === " ") {
            const reachedId = r.getReachedNodeId(s.waterfallLines);
            if (reachedId != null && s.doomAncestorId == null) {
              sel.toggleSelection(reachedId);
            }
          } else if (key.return) {
            const reachedId = r.getReachedNodeId(s.waterfallLines);
            if (reachedId != null) {
              const reachedNode = treeStore.nodes.get(reachedId);
              if (reachedNode?.isDir) {
                r.exitReach();
                n.jumpTo(reachedId);
              }
            }
          } else if (input === "]") {
            increaseDepth();
          } else if (input === "[") {
            decreaseDepth();
          } else if (input === "o") {
            const id = getTargetNodeId(s);
            if (id != null) openInFinder(id);
          } else if (input === "y") {
            const id = getTargetNodeId(s);
            if (id != null) copyPath(id);
          } else if (input === "." || key.escape) {
            r.exitReach();
          }
          return;
        }

        // Normal mode
        if (key.upArrow || input === "k") {
          n.moveCursor(-1, s.children.length, s.paneHeight);
          resetDepth();
        } else if (key.downArrow || input === "j") {
          n.moveCursor(1, s.children.length, s.paneHeight);
          resetDepth();
        } else if (key.rightArrow || input === "l" || key.return) {
          if (s.highlightedId != null) {
            n.drillIn(s.highlightedId);
            resetDepth();
          }
        } else if (key.leftArrow || input === "h" || key.backspace) {
          n.goUp();
          resetDepth();
        } else if (input === " ") {
          if (s.highlightedId != null && s.doomAncestorId == null) {
            sel.toggleSelection(s.highlightedId);
          }
        } else if (input === "]") {
          increaseDepth();
        } else if (input === "[") {
          decreaseDepth();
        } else if (input === ".") {
          if (s.waterfallLines.length > 0) {
            r.enterReach();
          }
        } else if (input === "P" || input === "p") {
          if (s.highlightedId != null) {
            setShowingPath(s.highlightedId);
          }
        } else if (input === "o") {
          const id = getTargetNodeId(s);
          if (id != null) openInFinder(id);
        } else if (input === "y") {
          const id = getTargetNodeId(s);
          if (id != null) copyPath(id);
        } else if (input === "C" || input === "c") {
          if (sel.selectedCount > 0) {
            onOpenCart();
          }
        } else if (input === "q") {
          onQuit();
        }
      },
      [treeStore, increaseDepth, decreaseDepth, resetDepth, onOpenCart, onQuit]
    )
  );

  const separator = "\u2500".repeat(columns);

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      <Breadcrumb
        navStack={nav.navStack}
        treeStore={treeStore}
        reaching={reach.reaching}
        selectedCount={selection.selectedCount}
      />
      <Box height={1}>
        <Text color={Colors.border}>{separator}</Text>
      </Box>
      <Box flexDirection="row" height={paneHeight}>
        <LeftPane
          treeStore={treeStore}
          currentNodeId={currentNodeId}
          cursorIdx={nav.cursorIdx}
          scrollOffset={nav.scrollOffset}
          selected={selection.selected}
          isFrozen={reach.reaching}
          doomAncestorId={doomAncestorId}
          width={leftWidth}
          height={paneHeight}
        />
        <Box width={separatorWidth} height={paneHeight} flexDirection="column">
          {Array.from({ length: paneHeight }, (_, i) => (
            <Text key={i} color={Colors.border}>{"\u2502"}</Text>
          ))}
        </Box>
        <RightPane
          waterfallLines={waterfallLines}
          reaching={reach.reaching}
          reachIdx={reach.reachIdx}
          selected={selection.selected}
          treeStore={treeStore}
          previewDepth={previewDepth}
          highlightedNode={highlightedNode}
          width={rightWidth}
          height={paneHeight}
        />
      </Box>
      <Box height={1}>
        <Text color={Colors.border}>{separator}</Text>
      </Box>
      <StatusBar reaching={reach.reaching} flashMsg={flashMsg} />
      {showingPath != null && (
        <Box
          position="absolute"
          flexDirection="column"
          alignItems="center"
          justifyContent="center"
          width={columns}
          height={rows}
        >
          <Box
            borderStyle="round"
            borderColor="cyan"
            paddingX={2}
            paddingY={1}
            flexDirection="column"
            alignItems="center"
          >
            <Text bold color="cyan">Full Path</Text>
            <Text wrap="truncate-end">
              {reconstructPath(showingPath, treeStore.nodes, treeStore.scanRoot)}
            </Text>
            <Text dimColor>press any key to dismiss</Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}
