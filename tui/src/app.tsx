import React, { useState, useCallback, useRef } from "react";
import { useApp } from "ink";
import { ScanningScreen } from "./screens/scanning.js";
import { ShopScreen } from "./screens/shop.js";
import { CartScreen } from "./screens/cart.js";
import { DeletingScreen } from "./screens/deleting.js";
import type { TreeStore, DeleteTarget } from "./lib/tree.js";
import { useSelection, type UseSelectionResult } from "./hooks/use-selection.js";
import { useNavigation, type UseNavigationResult } from "./hooks/use-navigation.js";

type Screen = "scanning" | "shop" | "cart" | "deleting";

interface AppProps {
  path: string;
}

export function App({ path }: AppProps) {
  const { exit } = useApp();
  const [screen, setScreen] = useState<Screen>("scanning");
  const [treeStore, setTreeStore] = useState<TreeStore | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<DeleteTarget[]>([]);

  // Navigation and selection state persist across screen transitions
  const nav = useNavigation(treeStore);
  const selection = useSelection(treeStore);

  const onScanComplete = useCallback((store: TreeStore) => {
    setTreeStore(store);
    setScreen("shop");
  }, []);

  const onScanError = useCallback(
    (msg: string) => {
      process.stderr.write(`Error: ${msg}\n`);
      exit();
    },
    [exit]
  );

  const onOpenCart = useCallback(() => {
    setScreen("cart");
  }, []);

  const onCartBack = useCallback(() => {
    setScreen("shop");
  }, []);

  const onCartRemove = useCallback(
    (nodeId: number) => {
      selection.removeSelection(nodeId);
      if (selection.selectedCount <= 1) {
        // Last item removed, go back
        setScreen("shop");
      }
    },
    [selection]
  );

  const onStartDelete = useCallback(
    (targets: DeleteTarget[]) => {
      setDeleteTargets(targets);
      setScreen("deleting");
    },
    []
  );

  const onDeleteComplete = useCallback(
    (_totalFreed: number, _skipped: number) => {
      selection.clearSelection();

      // Repair navStack: if current dir was deleted, walk up to first surviving ancestor
      if (treeStore && nav.navStack.length > 0) {
        const currentStack = [...nav.navStack];
        let repaired = false;
        while (currentStack.length > 1) {
          const top = currentStack[currentStack.length - 1];
          if (!treeStore.nodes.has(top)) {
            currentStack.pop();
            repaired = true;
          } else {
            break;
          }
        }
        if (repaired) {
          nav.jumpTo(currentStack[currentStack.length - 1]);
        }
      }

      setScreen("shop");
    },
    [treeStore, nav, selection]
  );

  const onDeleteInterrupted = useCallback(() => {
    setScreen("shop");
  }, []);

  const onQuit = useCallback(() => {
    exit();
  }, [exit]);

  if (screen === "scanning") {
    return (
      <ScanningScreen
        scanPath={path}
        onComplete={onScanComplete}
        onError={onScanError}
      />
    );
  }

  if (screen === "shop" && treeStore) {
    return (
      <ShopScreen
        treeStore={treeStore}
        nav={nav}
        selection={selection}
        onOpenCart={onOpenCart}
        onQuit={onQuit}
      />
    );
  }

  if (screen === "cart" && treeStore) {
    return (
      <CartScreen
        treeStore={treeStore}
        selected={selection.selected}
        onRemove={onCartRemove}
        onBack={onCartBack}
        onDelete={onStartDelete}
        totalSelectedSize={selection.totalSelectedSize}
      />
    );
  }

  if (screen === "deleting" && treeStore) {
    return (
      <DeletingScreen
        treeStore={treeStore}
        targets={deleteTargets}
        scanRoot={treeStore.scanRoot}
        onComplete={onDeleteComplete}
        onInterrupted={onDeleteInterrupted}
      />
    );
  }

  return null;
}
