export interface TreeNode {
  id: number;
  parentId: number;
  name: string;
  size: number;
  isDir: boolean;
  children: number[];
  needsResort?: boolean;
}

export interface TreeStore {
  nodes: Map<number, TreeNode>;
  rootId: number;
  scanRoot: string;
}

export function createTreeStore(scanRoot: string): TreeStore {
  return {
    nodes: new Map(),
    rootId: -1,
    scanRoot,
  };
}

export interface NodeMsg {
  id: number;
  parentId: number;
  name: string;
  size: number;
  isDir: boolean;
}

export function insertNode(store: TreeStore, msg: NodeMsg): void {
  const node: TreeNode = {
    id: msg.id,
    parentId: msg.parentId,
    name: msg.name,
    size: msg.size,
    isDir: msg.isDir,
    children: [],
  };
  store.nodes.set(msg.id, node);

  if (msg.parentId === -1) {
    store.rootId = msg.id;
  } else {
    const parent = store.nodes.get(msg.parentId);
    if (parent) {
      parent.children.push(msg.id);
      parent.needsResort = true;
    }
  }
}

export function sortChildren(node: TreeNode, nodes: Map<number, TreeNode>): void {
  node.children.sort((a, b) => {
    const na = nodes.get(a);
    const nb = nodes.get(b);
    if (!na || !nb) return 0;
    return nb.size - na.size;
  });
  node.needsResort = false;
}

export function reconstructPath(
  nodeId: number,
  nodes: Map<number, TreeNode>,
  scanRoot: string
): string {
  const parts: string[] = [];
  let current = nodeId;
  while (current !== -1) {
    const node = nodes.get(current);
    if (!node) break;
    if (node.parentId === -1) {
      // This is root node, use scanRoot as base
      break;
    }
    parts.unshift(node.name);
    current = node.parentId;
  }
  if (parts.length === 0) return scanRoot;
  // Join with scanRoot
  const base = scanRoot.endsWith("/") ? scanRoot.slice(0, -1) : scanRoot;
  return base + "/" + parts.join("/");
}

export function findQueuedAncestor(
  navStack: number[],
  selected: Set<number>
): number | null {
  // Walk the navStack from root towards current dir.
  // If any node on the stack is selected, that's the queued ancestor.
  for (const nodeId of navStack) {
    if (selected.has(nodeId)) {
      return nodeId;
    }
  }
  return null;
}

export function isUnderQueuedAncestor(
  nodeId: number,
  selected: Set<number>,
  nodes: Map<number, TreeNode>
): boolean {
  let current = nodeId;
  while (current !== -1) {
    if (selected.has(current)) return true;
    const node = nodes.get(current);
    if (!node) break;
    current = node.parentId;
  }
  return false;
}

export interface DeleteTarget {
  path: string;
  nodeId: number;
}

export function deduplicateSelections(
  selected: Set<number>,
  nodes: Map<number, TreeNode>,
  scanRoot: string
): DeleteTarget[] {
  // Remove items whose ancestor is also selected
  const dedupedIds: number[] = [];
  for (const id of selected) {
    let dominated = false;
    let current = nodes.get(id)?.parentId ?? -1;
    while (current !== -1) {
      if (selected.has(current)) {
        dominated = true;
        break;
      }
      const node = nodes.get(current);
      if (!node) break;
      current = node.parentId;
    }
    if (!dominated) {
      dedupedIds.push(id);
    }
  }
  return dedupedIds.map((id) => ({
    path: reconstructPath(id, nodes, scanRoot),
    nodeId: id,
  }));
}
