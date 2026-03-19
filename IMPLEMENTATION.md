# Artemis TUI — Implementation Guide

> **Purpose**: Single source of truth for the `art` TUI and the `artemis` C engine. Documents the architecture, protocol, data structures, and interaction model as implemented.

---

## 1. Architecture

Artemis is a high-performance macOS disk space analyzer optimized for Apple Silicon. It scans entire APFS filesystems in 3–8 seconds using Apple's `getattrlistbulk()` bulk metadata API.

### Two-layer design

```
┌──────────────────────┐                      ┌──────────────────────────┐
│   C binary            │   NDJSON on stdout   │   Ink (TypeScript) app    │
│   `artemis`           │ ──────────────────→  │   `art`                   │
│                       │                      │                           │
│  scan engine          │   paths on stdin     │  Launch Gate (sync)       │
│  NDJSON streaming     │ ◀──────────────────  │  TUI rendering            │
│  hardlink dedup       │   (delete mode only) │  Map-based tree assembly  │
│  C-delegated delete   │                      │  navigation state         │
│  JIT safety checks    │                      │  selection / cart         │
└──────────────────────┘                      └──────────────────────────┘
```

- **`art`** is the user-facing TUI (Ink/React for terminal).
- **`artemis`** is the headless data engine (C binary).
- `art` spawns `artemis` as a child process, reading NDJSON from its **stdout** and (for delete mode) writing paths to its **stdin**.
- Both binaries are co-located in the same directory. `art` finds `artemis` by looking next to its own executable path.

---

## 2. What is Ink

Ink is React for the terminal. Components are JSX, state is hooks (`useState`, `useEffect`), and Ink renders them as terminal output.

**Key things to know:**
- `<Box>` is the layout primitive. Every Box is flexbox. Use `flexDirection`, `flexGrow`, `width`, `height`.
- `<Text>` is the text primitive. Supports `color`, `bold`, `dimColor`, `italic`, `strikethrough`, `wrap="truncate-end"`.
- `<Text>` cannot contain `<Box>`. Layout nesting uses Box, text content uses Text.
- `useInput((input, key) => {...})` handles ALL keyboard input. No mouse events.
- `key` object has: `.upArrow`, `.downArrow`, `.leftArrow`, `.rightArrow`, `.return`, `.escape`, `.backspace`, `.tab`
- `input` is the raw character string (e.g., `"j"`, `"k"`, `" "`, `"."`, `"?"`)
- Colors are chalk strings: `"#7aa2f7"`, `"green"`, etc.
- No CSS transitions or animations. Animations use `setInterval` + state.
- `useStdout()` gives `stdout.columns` and `stdout.rows`.
- `<Spacer />` pushes content to edges (like `flex-grow: 1`).
- `<Box borderStyle="single">` draws box-drawing borders.

---

## 3. CLI entry points

```
$ art                    → launch gate, then scan full disk, open shop view
$ art [path]             → launch gate, then scan specific path, open shop view
$ artemis check <path>   → test FDA/permissions for <path>, exit 0, 2, or 42
$ artemis scan <path>    → stream NDJSON to stdout (progress → nodes → done)
$ artemis delete <path>  → read paths from stdin, delete with JIT checks, stream progress to stdout
```

`art` is always the TUI. `artemis` is always the headless engine. Users install via `brew install artemis` and get both.

### What "full disk" means

When `art` is invoked with no path argument, the scan root is `/System/Volumes/Data` (the APFS data volume where all user-visible files live on macOS). This is the same volume that Finder, About This Mac, and `diskutil` report on. The C binary already defaults to this path.

---

## 4. Protocol and invariants

This section precisely defines the NDJSON wire protocol between `artemis` and `art`.

### 4.1 General framing

- All messages are newline-delimited JSON (NDJSON): one JSON object per line, terminated by `\n`.
- **Encoding & Escaping**: Stdout NDJSON is UTF-8. The C side escapes control characters and quotes via `json_write_string()` in `json.c` (emits `\uXXXX` for control chars, `\\` for backslash, `\"` for quotes).
- **Strict Separation**: All output goes to **stdout**. Diagnostic/debug messages go to **stderr**.
  - **Invariant**: `scan` and `delete` emit ONLY NDJSON lines on stdout in all cases (including errors). All human-readable text goes to stderr.
- The TUI reads stdout line-by-line using Node's `readline` interface.

### 4.2 `artemis check <path>`

Tests whether the process has sufficient permissions to scan `<path>`.

On macOS, "Full Disk Access" (FDA) is a TCC (Transparency, Consent, and Control) entitlement.
- **Contextual testing**: The C binary only enforces the canonical FDA probe (testing `~/Library/Messages`) if `scanRoot` is `/System/Volumes/Data` or a known protected directory (like `/Users/<name>/Library`). For unprotected paths, it only verifies standard `R_OK`/`X_OK` permissions.

**Behavior:**
| Condition | Exit code | Stdout |
|-----------|-----------|--------|
| Has permission | 0 | (empty) |
| Needs Full Disk Access | 42 | (empty) |
| Regular permission denied | 2 | (empty) |
| Path does not exist | 1 | (empty) |
| Other error | 1 | (empty) |

**Invariant:** `check` produces no stdout output. Errors go to stderr.

### 4.3 `artemis scan <path>`

Scans the filesystem rooted at `<path>` and streams results.

#### Message types

**Progress (emitted every ~100 ms during Phase A scan):**
```json
{"type":"progress","scanned":<uint64>,"files":<uint64>,"path":"<string>"}
```
- `scanned`: cumulative bytes scanned so far (physical size).
- `files`: cumulative file+dir count seen so far.
- `path`: a recent path being scanned (for display).

**Node (streamed, one per line, after scan completes):**
```json
{"type":"node","id":<uint32>,"parentId":<int32>,"name":"<string>","size":<uint64>,"isDir":<bool>}
```
- `id`: sequential integer assigned during pre-order tree walk (root = 0).
- `parentId`: the `id` of this node's parent. Root node has `parentId: -1`.
- `name`: the entry name (not a full path). Root node's name is `"/"`.
- `size`: rolled-up physical size in bytes.
- `isDir`: `true` for directories, `false` for files.

Nodes are emitted in **pre-order** (parent before all its children). This guarantees that when the TUI receives a node, its parent has already been received and inserted into the Map.

**Cleanup categories (emitted once, after all nodes):**
```json
{"type":"cleanup","categories":[{"label":"<string>","size":<uint64>}, ...]}
```

**Done (final message):**
```json
{"type":"done"}
```

#### Size semantics

- **`size`** (on every node): The **rolled-up physical size** — this node's own allocated bytes plus the rolled-up sizes of all descendants.
- All sizes are **physical** (allocated blocks × block size), not logical. Sparse files and compressed files report actual disk usage.

#### Hardlink handling at scan time

The C scanner tracks seen inodes in a hash set. When a hardlinked file (nlink > 1) is encountered:
- **First occurrence**: its `physical_size` is counted and attributed to the node.
- **Subsequent occurrences**: `size_to_add = 0`. The node exists in the tree but contributes zero bytes.

**Invariant:** `root.size == total unique physical bytes scanned` (excluding hidden/system space).

#### Ordering and Protocol Guarantees

- **Strict Phasing**: Progress messages are emitted **only during Phase A** (the scan). They stop completely before any node/cleanup/done messages.
- **Node Ordering**: Nodes are emitted in **pre-order** (parent before children). The C side assigns sequential IDs starting at 0.
- Within a directory's children, nodes appear in scan order (not sorted by size). **The TUI sorts children by size descending** — done lazily per-directory when the user navigates to it.
- `done` is **always the last message** on stdout before exit.

#### NDJSON emission implementation

The tree is emitted via an **iterative pre-order walk** with an explicit heap-allocated stack (`StackEntry` array), not recursion. This is necessary because the LCRS tree can have very long sibling chains (directories with thousands of entries), and a naive recursive approach overflows the 8MB default thread stack on ~4M node trees. The iterative version uses ~12 bytes per stack entry vs ~64 bytes per recursive call frame.

The parent-before-child invariant is preserved. The order among cousins may differ from a purely recursive walk, but this doesn't matter since the TUI sorts children by size.

#### Exit codes for `scan`

| Condition | Exit code |
|-----------|-----------|
| Successful scan | 0 |
| Path does not exist | 1 |
| Permission denied | 42 |
| Other error (I/O, memory) | 1 |

**Invariant:** If `scan` exits non-zero, it will NOT have emitted a `done` message. The TUI handles this.

### 4.4 `artemis delete <scanroot>`

Reads absolute paths from **stdin**, deletes them with JIT safety checks, and streams progress to **stdout**. The scan root is passed as a positional argument (e.g., `artemis delete /System/Volumes/Data`).

#### Stdin framing

- One absolute path per line, UTF-8 encoded, terminated by `\n`.
- Paths must not contain newline characters.
- After writing all paths, the caller **closes stdin** (EOF) to signal the end of input.
- **Early Close**: If the caller closes stdin early, the C binary treats it identically to EOF.

#### Deletion behavior & Security

- **Path prefix validation**: Every path must start with `scan_root + "/"`. Paths outside the scan root are rejected.
- **Path length guards**: Lines longer than `PATH_MAX` (4096) are treated as errors.
- Paths are processed **in the order received**.
- For each path, `artemis` performs a JIT `lstat()` immediately before deletion.
- **Files** are deleted with `unlink()`.
- **Directories** are deleted recursively (depth-first via `opendir`/`readdir`).
  - **Single message invariant**: One NDJSON line per top-level path from stdin.
  - **Heartbeat**: Emitted every ~100ms during deep recursive deletions with `{"type":"heartbeat","current_path":"..."}`.
  - **Mount point guard**: Before recursing into a subdirectory, compares `st_dev` to prevent cross-filesystem deletion.
- **Freed bytes** are computed from `stat().st_blocks * 512` before deletion. For hardlinked files (nlink > 1), `freed` is 0.

#### Stdout messages

**Heartbeat:**
```json
{"type":"heartbeat","current_path":"<string>"}
```

**Per-item progress:**
```json
{"type":"delete_progress","current":<int>,"total":<int>,"path":"<string>","freed":<uint64>}
```

**Skipped items:**
```json
{"type":"delete_skipped","path":"<string>","reason":"<string>"}
```
Reasons: `"already_deleted"`, `"permission_denied"`, `"is_mount_point"`, `"io_error"`.

**Completion:**
```json
{"type":"delete_done","totalFreed":<uint64>,"deleted":<int>,"skipped":<int>}
```

#### Signal handling

- `signal(SIGPIPE, SIG_IGN)` at the top. Every `printf` checks return value for EPIPE — if the TUI dies, abort immediately.
- On first SIGINT, set a flag and stop processing remaining paths. Emit `delete_done` with partial totals, exit 0.
- On second SIGINT, `_exit(1)`.

#### Exit codes

| Condition | Exit code |
|-----------|-----------|
| All items processed (even if some skipped) | 0 |
| Fatal error (couldn't read stdin, memory) | 1 |

- **Counts Invariant**: `deleted + skipped == total` by construction.
- **Done Invariant**: `delete` always emits `delete_done` before exiting with code 0.

---

## 5. Screen flow

```
"launch gate" → "scanning"  →  "shop"  ⇄  "cart"  → "deleting"
                                            (C / Escape)
```

The Ink app has a single top-level state: `screen: "scanning" | "shop" | "cart" | "deleting"`. Each screen is a different component. Only one renders at a time.

### The "Fail-Fast" Launch Gate

- Before rendering the Ink UI, `art` **synchronously** spawns `artemis check <path>`.
- Exit 42 → print FDA message (plain text, not Ink) and `process.exit(1)`.
- Exit 1 → print error and exit.
- Exit 0 → proceed to render the Ink app and start scanning.

### Scanning screen

- Spawns `artemis scan [path]` as a child process.
- Shows an animated spinner, file counter, cumulative bytes scanned, node count, and current path.
- The `useScanner` hook reads stdout line-by-line via `readline`.
- **Progress lines** update the counter UI.
- **Node lines** are parsed and inserted into the flat `Map<number, TreeNode>`. Each node's `id` becomes the Map key. The node is appended to its parent's `children` array. Node count state is batched (updated every 10,000 nodes) to keep the UI responsive.
- Children are **not sorted during ingestion**. Sorting is deferred to navigation time.
- When `{"type":"done"}` arrives → transition to shop screen.

### Shop screen (the main view)

Two-pane layout: left pane (directory listing) + right pane (treemap waterfall preview). This is where 90% of interaction happens. Full details in §7.

### Cart screen

Shows all items queued for deletion.

- **Layout**: List of queued paths with sizes. Summary footer with total reclaimable size.
- **Interactions**:
  - `↑`/`↓` or `j`/`k`: navigate queued items.
  - `Space` or `Backspace`: remove highlighted item from cart.
  - `Escape`: return to shop screen.
  - `D` or `Enter`: initiate deletion flow (shows `[y/N]` confirmation first).

### Deletion flow

**Phase 1 — Confirmation:**
Pressing `D`/`Enter` shows a `[y/N]` confirmation prompt.

**Phase 2 — C-delegated deletion:**
Typing `y` transitions to `screen: "deleting"`.
1. The TUI deduplicates overlapping selections: if a parent and child are both selected, only the parent is sent. Returns `DeleteTarget[]` (path + nodeId pairs) for O(1) tree lookups during deletion.
2. Node spawns `artemis delete <scanRoot>` and writes paths using backpressure-aware `stdin.write()`. Pauses when `write()` returns `false`, resumes on `'drain'`.
3. The C binary processes each path with JIT `lstat()` and streams progress.
4. The UI displays progress with item count and freed bytes.

**Signal Handling (SIGINT):**
During the `deleting` screen, a single Ctrl+C shows a warning banner. A second Ctrl+C kills the child process with SIGKILL.

**Phase 3 — Real-time tree mutation:**
`delete_progress` messages are processed immediately as they arrive:
1. Before sending paths, the TUI builds a `Map<string, number>` linking paths to node IDs (from `DeleteTarget[]`).
2. As each `delete_progress` arrives, the TUI looks up the node ID. If missing (already removed by ancestor), it's ignored.
3. It subtracts the deleted node's `size` from every ancestor up to root and sets `needsResort = true` on each.
4. It removes the node from its parent's `children` array and deletes its entire subtree from the `nodes` Map.
5. When `delete_done` arrives, clear the selection set and return to the shop screen. The `onComplete` callback receives `totalFreed` and `skipped` count.

---

## 6. TUI state model

```
screen: "scanning" | "shop" | "cart" | "deleting"

// Tree data
nodes: Map<number, TreeNode>    — flat map, O(1) lookups
rootId: number
scanRoot: string                — the target path passed to `artemis scan`
scanPhase: "scanning" | "building" | "done"

// Navigation
navStack: number[]              — stack of directory node IDs (root → current)
cursorIdx: number               — highlighted row index in left pane
scrollOffset: number            — viewport scroll position

// Selection
selected: Set<number>           — node IDs queued for deletion

// Preview
previewDepth: number            — right pane depth (2–5)

// Reach
reaching: boolean
reachIdx: number                — index into selectable waterfall lines

// Deletion
deleteProgress: { current: number, total: number, path: string, freed: number } | null
totalFreed: number              — cumulative bytes freed (from C)

// Derived (computed, not stored)
currentNode = nodes.get(navStack[navStack.length - 1])
children = currentNode.children.map(id => nodes.get(id))
highlighted = children[cursorIdx]
waterfallLines = buildWaterfallLines(highlighted, rows, previewDepth, nodes)
inDoomZone = findQueuedAncestor(navStack, selected, nodes) !== null
```

### Node-side TreeNode interface

```typescript
interface TreeNode {
  id: number           // opaque ID assigned by C. Dense 0..N-1.
  parentId: number     // parent's assigned ID (root has parentId = -1)
  name: string
  size: number         // rolled-up physical size (bytes), updated after deletions
  isDir: boolean
  children: number[]   // child IDs, sorted by size descending (lazy)
  needsResort?: boolean // flag to trigger lazy re-sort after a deletion mutates sizes
}
```

**Paths are NOT stored in tree nodes.** The TUI reconstructs paths on-the-fly via `reconstructPath(nodeId)` which walks the `parentId` chain up to root, using `scanRoot` as the root's base path.

`deduplicateSelections(selected)` returns `DeleteTarget[]` (path + nodeId pairs), sorted and filtered to ensure descendants aren't over-counted. This avoids the O(n*depth) map-building that would otherwise be needed during deletion.

---

## 7. Shop view — the main interface

### Layout

```
┌─ Title bar ──────────────────────────────────────────────────┐
│  ARTEMIS                                    [REACH] 3 queued  │
├─ Breadcrumb ─────────────────────────────────────────────────┤
│  ~ / Library / Caches                             18.6GB      │
├──────────────────────────────┬────────────────────────────────┤
│  LEFT PANE (52%)             │  RIGHT PANE (48%)              │
│  Directory listing           │  Treemap waterfall preview     │
│  - sorted by size desc       │  - depth-indented, proportional│
│  - proportional bars         │  - reach mode cursor           │
│  - cursor + selection state  │                                │
├──────────────────────────────┴────────────────────────────────┤
│  Status bar — context-sensitive keybinding hints               │
└───────────────────────────────────────────────────────────────┘
```

### Left pane — directory listing

Shows children of the current directory, sorted by size descending. Each row:

```
▸ Caches/                    18.6GB █████░░░
  com.apple.Safari/           4.2GB ██░░░░░░
◉ node_modules/               3.2GB █░░░░░░░  ← selected (queued for deletion)
```

- **Icon**: `▸` cursor on dir, ` ` files, `◉` selected items (red)
- **Name**: truncated if too long. Dirs get trailing `/`
- **Size**: right-aligned, human-readable (base-10: KB, MB, GB, TB)
- **Bar**: proportional to `item.size / parent.size`, 8 chars of `█` and `░`

**Scroll:** Cursor-follows-viewport. When cursor moves past visible area, viewport shifts so cursor stays visible.

### Right pane — treemap waterfall preview

Shows the contents of whatever folder the left pane cursor is on. Each item gets rows proportional to its size, and nested children are indented.

- Default depth: 2 levels. Adjustable with `]`/`[` (range 2–5).
- Depth resets to 2 when the left pane cursor moves.
- When too many children exist, smallest are collapsed into a `… N more` summary line.

### Breadcrumb

Shows the navigation path. Collapses progressively at deep levels:

- Depth 1–3: full path → `~ / Projects / ml-training`
- Depth 4–5: middle collapsed → `~ / Projects / .. / imagenet-raw`
- Depth 6+: aggressive → `~ / ..4.. / 2024-batch / augmented`

Depth counter on the right side, color-coded: gray (1–3), amber (4–5), red (6+).

### Terminal Resize Handling

The TUI subscribes to `stdout.on("resize")`. When dimensions change:
- Layout is re-computed from `stdout.columns/rows` plus existing state.
- `scrollOffset` and `cursorIdx` are clamped to new visible boundaries.
- **Strict Truncation**: Every `<Text>` in the left and right panes uses `wrap="truncate-end"` to prevent line wrapping. If a line wraps, it breaks the 1:1 mapping of `cursorIdx` to visual rows.

---

## 8. Interaction model

### Input routing

The app has a **single top-level `useInput` handler** that dispatches based on `screen` and `reaching`:

```
if (screen === "scanning") → ignore all input (or allow q to quit)
if (screen === "shop" && reaching) → reach mode keys
if (screen === "shop" && !reaching) → normal mode keys
if (screen === "cart") → cart keys
if (screen === "deleting") → ignore (or allow force-quit)
```

### Normal mode (shop screen)

| Key | Action |
|-----|--------|
| `↑`/`k` | Cursor up |
| `↓`/`j` | Cursor down |
| `→`/`l`/`Enter` | Drill into folder (no-op on files) |
| `←`/`h`/`Backspace` | Go up one level (no-op at root) |
| `Space` | Toggle selection (queue/unqueue for deletion) |
| `]` | Expand right pane depth +1 (max 5) |
| `[` | Collapse right pane depth −1 (min 2) |
| `.` | Enter reach mode |
| `C` | Open cart view |
| `P` | Show full absolute path (dismissed by any key) |
| `q` | Quit |

### Reach mode

Reach mode lets the user "extend their arm" into the right pane preview to select items deep in the tree without navigating away. The left pane freezes and dims. An orange cursor appears in the right pane.

| Key | Action |
|-----|--------|
| `↑`/`k` | Move reach cursor up (skips summary lines) |
| `↓`/`j` | Move reach cursor down |
| `Space` | Toggle selection on reached item |
| `Enter` | Jump to reached item (dir → drill in, file → navigate to parent) |
| `]`/`[` | Adjust depth |
| `.`/`Escape` | Exit reach mode |

**Visual changes in reach mode:**
- Left pane: dimmed/frozen, cursor fades
- Right pane: orange tint, `›` cursor on files, `▸` on folders
- Title bar: orange `REACH` badge
- Status bar: reach-specific hints

### Doom zone (selection cascade)

When the user navigates INTO a folder that's already queued for deletion (or is a descendant of one), the UI enters "doom zone":

1. **Sticky red banner** at top of left pane: `✕ Inside queued folder`
2. **All rows muted** with `~` icon and `queued` label
3. **Space key disabled** — cannot create contradictory sub-selections

**Implementation:** Doom zone status is computed as a pure derived value (`findQueuedAncestor(navStack, selected)`) at render time. NOT stored as state to avoid React batching staleness.

In reach mode, each waterfall line checks `isUnderQueuedAncestor(nodeId)`. Muted items have Space disabled but Enter still works.

---

## 9. Color palette

Tokyo Night theme throughout:

| Role | Color |
|------|-------|
| Dir names (bright) | `#7aa2f7` |
| Dir names (dim) | `#3d59a1` |
| File names (bright) | `#c0caf5` |
| File names (dim) | `#565f89` |
| Sizes | `#e0af68` |
| Selected / danger | `#f7768e` |
| Reach mode accent | `#ff9e64` |
| Safe verdict | `#9ece6a` |
| Info | `#7dcfff` |
| Muted text | `#414868` |
| Frozen text | `#3b4261` |
| Bars depth 0/1/2/3 | `#7aa2f7` / `#3d79d6` / `#2d6abf` / `#1d5ba8` |
| Bar empty | `#24283b` |

---

## 10. Error handling and edge cases

### `artemis scan` exits non-zero

- The `useScanner` hook listens for the child process `close` event.
- If exit code ≠ 0 and no `done` message was received:
  - Exit code 42 → display "Permission denied" error screen.
  - Otherwise → display generic error screen.

### Malformed NDJSON

- The `readline` handler wraps `JSON.parse()` in a try/catch.
- Malformed lines are dropped. Since nodes are streamed individually, a single malformed line loses only that node.

### Filesystem changes between scan and delete

- The TUI tolerates `"already_deleted"` for any item during the delete phase.
- True safety is enforced by the C binary's JIT `lstat()` checks.

### `artemis delete` fails partway

- Each item's success/failure is reported individually.
- The TUI updates the tree only for successfully deleted items. Skipped items remain unchanged.

### Overlapping selections in cart

When the user selects both a parent and a child:
1. Before sending to `artemis delete`: the TUI deduplicates paths. Algorithm: reconstruct all paths, sort lexicographically, prefix-scan to filter out descendants.
2. The `deduplicateSelections()` function returns `DeleteTarget[]` with path + nodeId pairs for O(1) lookups during tree mutation.

### Post-deletion tree consistency

After deletion, the TUI updates the tree by:
1. For each deleted node, remove it from its parent's `children` array and from the Map.
2. Subtract the deleted node's `size` from every ancestor up to root, set `needsResort = true`.
3. This keeps `parent.size == sum(child.size for child in children)` invariant intact.

The tree's total size may diverge from actual disk usage after deletion (due to hardlink deduplication edge cases), but remains internally self-consistent for navigation.

---

## 11. C binary internals

### APFS inode consistency

A critical implementation detail: `getattrlistbulk()` reports `ATTR_CMN_FILEID` for each entry, but `fstat()` on a directory file descriptor can return a **different** inode number for APFS firmlinked or mounted directories. For example, `/System/Volumes/Data/Volumes/SomeDrive` might have `getattrlistbulk` FILEID=357255430 but `fstat` st_ino=2.

Since `build_tree()` indexes nodes by FILEID, using `fstat`-based parent inodes causes massive tree corruption (187,000+ placeholder parents, nodes linked to wrong directories).

**Solution — FILEID propagation:**
- The work queue carries `WorkItem { path, fileid }` pairs, not bare path strings.
- When `scan_directory()` discovers a subdirectory, it records the entry's `ATTR_CMN_FILEID` from `getattrlistbulk` and passes it as the `dir_fileid` parameter when that subdirectory is later scanned.
- The root directory's FILEID is obtained via `getattrlist()` (not `stat()`) for consistency.
- `scan_directory()` uses `dir_fileid` as `parent_inode` for all entries, instead of `fstat(fd)->st_ino`.

### Cross-volume boundary detection

Mounted external volumes (e.g., external APFS drives at `/System/Volumes/Data/Volumes/...`) have their own inode namespace. FILEIDs from different volumes can collide (e.g., inode 2 exists on every volume), corrupting the tree.

**Solution:** `scan_directory()` checks `fstat(fd)->st_dev` against the root volume's device ID (set at startup via `scanner_set_root_dev()`). Directories on a different device are skipped entirely, analogous to `du -x`.

### File structure

| File | Purpose |
|------|---------|
| `main.c` | Subcommand routing (`check`, `scan`, `delete`, legacy). Progress threads (ANSI for legacy, JSON for scan mode). Root FILEID acquisition via `getattrlist()`. |
| `scanner.c/h` | `getattrlistbulk()`-based directory crawler. 64KB buffer. Returns `WorkItem[]` (path + fileid). Cross-volume device check. |
| `workqueue.c/h` | Thread-safe work queue storing `WorkItem { path, fileid }`. Atomic `active_threads` for termination detection. Batch push for efficiency. |
| `threads.c/h` | P-core thread pool. Detects P-core count via `hw.perflevel0.physicalcpu`. QOS_CLASS_USER_INITIATED. 10GB virtual arenas per thread (lazy-committed). |
| `arena.c/h` | Bump allocator over `mmap`'d virtual regions. Zero-copy string storage. |
| `tree.c/h` | LCRS tree construction via khash (inode→TreeNode). Hardlink dedup via inode set. Iterative NDJSON emission with explicit stack. |
| `report.c/h` | Text report (legacy mode). Cleanup category detection (Xcode DerivedData, iOS Simulators, Caches, Homebrew, npm/Yarn, Trash, Logs). JSON cleanup emission. |
| `json.c/h` | `json_write_string()` for proper escaping. `json_printf_check()` for EPIPE detection. |
| `delete.c/h` | Stdin path reader with length guards. JIT `lstat()`. Recursive `rmdir`. Mount point guard. Heartbeats. SIGINT handling (graceful first, force second). |
| `safety.c/h` | `safety_check()` returns 0/1/2/42. FDA probe via `~/Library/Messages`. Mount point caching. Path skip rules (Spotlight, fseventsd, iCloud, CloudStorage, Containers, firmlinks). APFS/HFS validation. |
| `types.h` | `ScanRecord` (40 bytes), `TreeNode` (56 bytes), `ThreadState` (128-byte aligned). |

---

## 12. Ink project file structure

```
tui/
  package.json              — ink 5.1.0, react 18.3.1, ink-spinner 5.0.0, meow 13.0.0
  tsconfig.json             — ES2022, strict, nodenext, react-jsx
  src/
    index.tsx               — entry point, launch gate check, render(<App />)
    app.tsx                 — root component, screen router, top-level state
    screens/
      scanning.tsx          — spinner, file counter, spawns artemis scan
      shop.tsx              — 2-pane browser (main view), P key overlay
      cart.tsx              — deletion review + [y/N] confirmation
      deleting.tsx          — deletion progress, freed bytes, heartbeat display
    components/
      left-pane.tsx         — directory listing with cursor and scroll
      left-row.tsx          — single left pane row (icon, name, size, bar)
      right-pane.tsx        — waterfall preview with reach cursor
      waterfall-row.tsx     — single waterfall line with depth coloring
      breadcrumb.tsx        — collapsing path breadcrumb with depth indicator
      status-bar.tsx        — context-sensitive key hints (normal vs reach)
      doom-banner.tsx       — selection cascade warning
    hooks/
      use-navigation.ts    — navStack, cursorIdx, scroll, drill/back, lazy sorting
      use-selection.ts     — selected set, toggle, doom zone detection, dedup → DeleteTarget[]
      use-reach.ts         — reach mode state, enter/exit/jump, cursor movement
      use-preview.ts       — previewDepth, buildWaterfallLines (proportional row allocation)
      use-scanner.ts       — spawns scan, readline parsing, streaming NDJSON → Map, batched updates
      use-delete.ts        — spawns delete, backpressure stdin, real-time tree mutation, SIGINT
      use-terminal-size.ts — resize events, state clamping
    lib/
      tree.ts              — TreeNode interface, TreeStore, insertNode, reconstructPath, deduplicateSelections
      format.ts            — fmtSize (base-10: KB, MB, GB, TB), renderBar (█░)
      colors.ts            — Tokyo Night palette constants
      artemis.ts           — binary location/spawning (checkAccess, spawnScan, spawnDelete)
```

---

## 13. Known limitations & future work

- **No surgical deselect** — can't exclude a child from a selected parent. Must deselect parent and re-select siblings individually.
- **No breadcrumb-hop** — can't jump to intermediate breadcrumb segments.
- **No yank** — no `Y` key to copy path to clipboard.
- **No bookmarks** — no mark/toggle for comparing two deep locations.
- **Post-deletion size drift** — after deletion, tree sizes are approximately correct but may drift from true disk state due to hardlink deduplication. Rescan for accurate numbers.
- **No incremental scan** — the TUI waits for the full scan to complete before rendering the shop view.
- **External volumes excluded** — cross-volume mount boundaries are skipped to prevent inode namespace collisions. External drives are not shown in the tree.
- **No packaging** — esbuild bundle, standalone `art` binary wrapper, and Homebrew formula are not yet built.
- **Post-deletion navStack repair** — if the user was inside a deleted directory, the navStack is not yet truncated to the deepest surviving ancestor.
- **Cart redundancy labels** — overlapping selections are deduplicated before sending to delete, but the cart UI does not yet show `↳ included in parent` labels on redundant items.
