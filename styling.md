# Artemis — Component Styling Reference

> Pure visual styling extracted from the prototype. No business logic, state management, or event handlers. Use as a design token + component appearance guide.

---

## 1. Color palette (Tokyo Night)

```typescript
const Colors = {
	// ── Backgrounds ──
	bg: "#1a1b26", // App shell
	bgPane: "#16161e", // Left & right pane default
	bgHighlight: "#283457", // Left pane cursor row
	bgSelected: "#3b2a2a", // Left pane selected (queued) row
	bgReach: "#1e2a3a", // Right pane during reach mode
	bgReachHighlight: "#2a3f5f", // Right pane reach cursor row
	bgFrozenHighlight: "#1e2333", // Left pane cursor row when frozen (during reach)
	bgTitleBar: "#13131a", // Title bar & status bar
	bgBarEmpty: "#24283b", // Empty portion of size bars

	// ── Text ──
	textPrimary: "#c0caf5", // Default bright text
	textDim: "#565f89", // Non-highlighted row text
	textMuted: "#414868", // Lowest-emphasis text (separators, labels, hints)
	textFrozen: "#3b4261", // All text in frozen/reach state

	// ── Semantic accents ──
	accent: "#7aa2f7", // Directories, primary action, cursor border
	accentDim: "#3d59a1", // Directories when not highlighted
	green: "#9ece6a", // Safe verdict
	yellow: "#e0af68", // Sizes (highlighted), caution verdict
	red: "#f7768e", // Selected/queued items, critical verdict, danger
	cyan: "#7dcfff", // Info level, depth indicator when expanded
	magenta: "#bb9af7", // (Reserved)
	orange: "#ff9e64", // Reach mode accent (cursor, badge, border, hints)

	// ── Borders ──
	border: "#3b3d52", // Default panel borders
	borderReach: "rgba(255,158,100,0.2)", // Right pane border during reach
	borderReachHeader: "rgba(255,158,100,0.15)", // Right pane header divider during reach

	// ── Size bars ──
	barFull: "#7aa2f7", // Highlighted row bar fill
	barDim: "#29366f", // Non-highlighted row bar fill
	barFrozen: "#252836", // Bars when left pane is frozen

	// ── Safety panel verdict tints ──
	safeBorderCrit: "rgba(247,118,142,0.3)",
	safeBorderWarn: "rgba(224,175,104,0.3)",
	safeBorderSafe: "rgba(158,206,106,0.3)",
	safeBgCrit: "rgba(247,118,142,0.05)",
	safeBgWarn: "rgba(224,175,104,0.05)",
	safeBgSafe: "rgba(158,206,106,0.05)",
	safeTagBorderCrit: "rgba(247,118,142,0.4)",
	safeTagBorderWarn: "rgba(224,175,104,0.4)",
	safeTagBorderSafe: "rgba(158,206,106,0.4)",
}

// Bar colors by depth level (deeper = dimmer blue)
const depthBarColors = ["#7aa2f7", "#3d79d6", "#2d6abf", "#1d5ba8"]

// Text colors by depth level
const depthTextColors = ["#c0caf5", "#a9b1d6", "#8890ab", "#6b7394"]
```

---

## 2. Typography

```
Font stack: 'SF Mono', 'Fira Code', 'JetBrains Mono', 'Cascadia Code', Menlo, Monaco, 'Courier New', monospace
Base size:  12px
Line height: 19px

Size labels:     11px
Bars:            9px, letter-spacing: -0.5
Status bar:      10px
Safety tags:     9-10px
Depth indicator: 10px
```

---

## 3. Unicode characters used

```
█  \u2588   Bar fill block
░  \u2591   Bar empty block
▸  \u25B8   Directory icon / reach cursor on folder
◉  \u25C9   Selected (queued) icon
›  \u203A   Reach cursor on file / depth chevron
…  \u2026   Ellipsis in "… N more" summaries
─  \u2500   Horizontal rule in "── N items ──" footer
│  \u2502   Depth gutter mark (left-side connector)
~           Doom zone lock icon (replaces normal icon for inherited selections)
✕           Doom zone banner dismiss/alert icon
```

---

## 4. App shell

```
┌─────────────────────────────────────────────┐
│  Title bar          bg: #13131a             │
├─────────────────────────────────────────────┤
│  Breadcrumb         bg: #16161e             │
├──────────────────────┬──────────────────────┤
│  Left pane  52%      │  Right pane  48%     │
│  bg: #16161e         │  bg: #16161e         │
│                      │  (reach: #1e2a3a)    │
├──────────────────────┴──────────────────────┤
│  Status bar          bg: #13131a            │
└─────────────────────────────────────────────┘
```

### Outer container

```
background:    #1a1b26
border:        1px solid #3b3d52
               → during reach: 1px solid #ff9e64
border-radius: 8px  (web mockup only; N/A in terminal)
```

---

## 5. Title bar

```
background:     #13131a
border-bottom:  1px solid #3b3d52
padding:        8px 14px
```

| Element                  | Color                   | Size | Weight                                               |
| ------------------------ | ----------------------- | ---- | ---------------------------------------------------- |
| App name "ARTEMIS"       | `#414868`               | 11px | 400, uppercase, letter-spacing: 1                    |
| REACH badge              | `#ff9e64`               | 10px | 700, letter-spacing: 0.5                             |
| REACH badge bg           | `rgba(255,158,100,0.1)` | —    | border: 1px solid rgba(255,158,100,0.25), radius 3px |
| Queue counter "N queued" | `#f7768e`               | 11px | 400                                                  |

---

## 6. Breadcrumb bar

```
background:     #16161e
border-bottom:  1px solid #3b3d52
padding:        5px 14px
font-size:      11px
```

| Element                    | Color     |
| -------------------------- | --------- |
| Separator `/`              | `#414868` |
| Intermediate segments      | `#414868` |
| Current (last) segment     | `#7aa2f7` |
| Total size (right-aligned) | `#414868` |

---

## 7. Left pane row

**Row container:**

```
height:       20px
padding:      0 4px 0 2px
border-left:  2px solid transparent
              → highlighted: 2px solid #7aa2f7
              → highlighted + frozen: 2px solid #414868
```

### State table

| State                            | Row bg        | Opacity  | Icon color  | Name color     | Size color | Bar color          |
| -------------------------------- | ------------- | -------- | ----------- | -------------- | ---------- | ------------------ |
| **Normal file**                  | transparent   | 1        | `#414868`   | `#565f89`      | `#414868`  | `#29366f`          |
| **Normal dir**                   | transparent   | 1        | `#414868`   | `#3d59a1`      | `#414868`  | `#29366f`          |
| **Highlighted file**             | `#283457`     | 1        | `#414868`   | `#c0caf5` bold | `#e0af68`  | `#7aa2f7`          |
| **Highlighted dir**              | `#283457`     | 1        | `#414868`   | `#7aa2f7` bold | `#e0af68`  | `#7aa2f7`          |
| **Selected**                     | `#3b2a2a`     | 1        | `#f7768e` ◉ | `#565f89`      | `#414868`  | `#29366f`          |
| **Frozen (not highlighted)**     | transparent   | dimColor | `#414868`   | `#3b4261`      | `#3b4261`  | `#252836`          |
| **Frozen (highlighted)**         | `#1e2333`     | dimColor | `#414868`   | `#3b4261`      | `#3b4261`  | `#252836`          |
| **Doomed (inherited selection)** | transparent   | dimColor | `#3b4261` ~ | `#3b4261`      | `#414868`  | `#f7768e` dimColor |
| **Doomed + highlighted**         | `#3b2a2a` dim | dimColor | `#3b4261` ~ | `#3b4261`      | `#414868`  | `#f7768e` dimColor |

> **Doomed rows** also display a right-aligned `queued` label in `#414868` dimColor. Space key is disabled.

### Sub-elements

| Element                | Width      | Align          | Font size                |
| ---------------------- | ---------- | -------------- | ------------------------ |
| Icon (`▸` / `◉` / ` `) | 16px fixed | left           | 12px                     |
| Name                   | flex: 1    | left, truncate | 12px                     |
| Size                   | 52px fixed | right          | 11px                     |
| Bar                    | auto       | left           | 9px, letter-spacing -0.5 |

---

## 8. Right pane header

```
padding:        5px 8px
border-bottom:  1px solid #3b3d52
                → during reach: 1px solid rgba(255,158,100,0.15)
```

| Element              | Color                                      | Size | Weight |
| -------------------- | ------------------------------------------ | ---- | ------ |
| Folder name          | `#7aa2f7` (dir) / `#c0caf5` (file)         | 12px | 700    |
| Total size           | `#e0af68`                                  | 10px | 400    |
| Depth indicator "d2" | `#414868` (default) / `#7dcfff` (expanded) | 10px | 400    |
| Depth chevrons "››"  | same as depth indicator                    | 10px | 400    |

---

## 9. Waterfall row (right pane)

**Row container:**

```
height:        19px
padding:       0px 6px 0px 2px
padding-left:  (depth * 14) + 2  px    ← indentation
border-left:   2px solid transparent
               → reach cursor: 2px solid #ff9e64
background:    transparent
               → reach cursor: #2a3f5f
```

### State table

| State                   | Cursor icon   | Name color       | Name weight | Name decoration                             | Size color              | Bar color               |
| ----------------------- | ------------- | ---------------- | ----------- | ------------------------------------------- | ----------------------- | ----------------------- |
| **Normal (depth 0)**    | ` `           | `#7aa2f7`        | 400         | none                                        | `#e0af68`               | `#7aa2f7`               |
| **Normal (depth 1)**    | ` `           | `#3d79d6`        | 400         | none                                        | `#414868`               | `#3d79d6`               |
| **Normal (depth 2)**    | ` `           | `#2d6abf`        | 400         | none                                        | `#414868`               | `#2d6abf`               |
| **Normal (depth 3)**    | ` `           | `#1d5ba8`        | 400         | none                                        | `#414868`               | `#1d5ba8`               |
| **Summary "… N more"**  | ` `           | `#414868` italic | 400         | none                                        | `#414868`               | `#414868` opacity 0.5   |
| **Empty "(empty)"**     | —             | `#414868` italic | 400         | none                                        | —                       | —                       |
| **Reach cursor (file)** | `›` orange    | `#ff9e64`        | 600         | none                                        | (same as normal)        | (same)                  |
| **Reach cursor (dir)**  | `▸` orange    | `#ff9e64`        | 600         | none                                        | (same as normal)        | (same)                  |
| **Selected**            | `◉` red       | `#f7768e`        | 400         | line-through (color: rgba(247,118,142,0.4)) | `rgba(247,118,142,0.6)` | `rgba(247,118,142,0.4)` |
| **Doomed (inherited)**  | `~` `#3b4261` | `#3b4261`        | 400         | none                                        | `#414868`               | `#3b4261` dimColor      |

> **Doomed waterfall rows** also display a right-aligned `queued` label. Space is disabled for these items during reach mode. Reach cursor can still land on doomed items (for navigation via Enter).

### Sub-elements

| Element               | Width                     | Font size                         |
| --------------------- | ------------------------- | --------------------------------- |
| Cursor/selection icon | 14px fixed                | 11px                              |
| Name                  | flex: 1, truncate         | 12px (depth 0), 11.5px (depth 1+) |
| Size                  | 44px fixed, right-aligned | 11px                              |
| Bar                   | auto                      | 9px, letter-spacing -0.5          |

### Bar rendering formula

```
indent       = depth * 14 px  (or depth * 2 chars in terminal)
barCols      = maxBarCols - (depth * 2)
filledCols   = max(pct > 0.005 ? 1 : 0,  round(pct * barCols))
bar          = '█'.repeat(filledCols) + '░'.repeat(barCols - filledCols)
```

### Flat whale footer

Shown when highlighted folder has 50+ children:

```
padding:      6px 8px
border-top:   1px solid #3b3d52
margin-top:   4px
color:        #414868
font-size:    10px
text-align:   center
format:       "── {count} items ──"
```

---

## 10. Doom zone banner

Shown at the top of the left pane when the user is inside a queued folder's subtree. Occupies 1 row.

```
background:    tinted red (use backgroundColor on Box, or dimColor on red text)
height:        1 row
```

| Element                          | Color              | Weight | Notes                              |
| -------------------------------- | ------------------ | ------ | ---------------------------------- |
| `✕` icon                         | `#f7768e`          | normal | Left-aligned, 3 chars with padding |
| Label "Inside queued folder:"    | `#f7768e` dimColor | normal | —                                  |
| Ancestor path                    | `#f7768e`          | bold   | truncate-end                       |
| Hint "(Space to unqueue parent)" | `#414868` dimColor | normal | Right-aligned via Spacer           |

---

## 11. Safety check panel

Inserted between right pane header and waterfall content.

### Container

```
border-bottom:  1px solid {verdict-tinted}
background:     {verdict-tinted-bg}
font-size:      11px
flex-shrink:    0
```

| Verdict  | Border color            | Background               |
| -------- | ----------------------- | ------------------------ |
| Loading  | `#3b3d52`               | transparent              |
| Critical | `rgba(247,118,142,0.3)` | `rgba(247,118,142,0.05)` |
| Warning  | `rgba(224,175,104,0.3)` | `rgba(224,175,104,0.05)` |
| Safe     | `rgba(158,206,106,0.3)` | `rgba(158,206,106,0.05)` |

### Loading state

```
padding:     6px 10px
color:       #414868
font-style:  italic
text:        "checking…"
```

### Verdict tag

```
padding:       0px 4px
font-size:     10px
font-weight:   700
border-radius: 2px
```

| Verdict  | Text color | Border                            |
| -------- | ---------- | --------------------------------- |
| NOT SAFE | `#f7768e`  | `1px solid rgba(247,118,142,0.4)` |
| CAUTION  | `#e0af68`  | `1px solid rgba(224,175,104,0.4)` |
| SAFE     | `#9ece6a`  | `1px solid rgba(158,206,106,0.4)` |

### Verdict line

```
padding:        2px 10px 4px
font-weight:    700
font-size:      11px
layout:         flex row, align center, gap 6
```

- Tag: see above
- Filename: `#414868`, weight 400, size 10px, truncate

### Check lines

```
padding:      1px 10px 1px 12px
layout:       flex row, gap 6, align flex-start
```

| Element                | Width      | Size   | Weight | Color                                                            |
| ---------------------- | ---------- | ------ | ------ | ---------------------------------------------------------------- |
| Level tag `[CRIT]` etc | 34px fixed | 9px    | 600    | CRIT: `#f7768e`, WARN: `#e0af68`, INFO: `#7dcfff`, OK: `#9ece6a` |
| Message                | flex       | 10.5px | 400    | `#565f89`                                                        |
| Detail (after "—")     | —          | 10px   | 400    | `#414868`                                                        |

### Dismiss hint

```
padding:    2px 10px 1px 12px
color:      #414868
font-size:  9.5px
"?" key:    #ff9e64
```

---

## 12. Status bar

```
background:   #13131a  (normal)  /  rgba(255,158,100,0.06) (reach)
border-top:   1px solid #3b3d52  (normal)  /  rgba(255,158,100,0.2) (reach)
height:       1 row
layout:       flex row, space-between
```

| Mode      | Background                 | Border-top                        |
| --------- | -------------------------- | --------------------------------- |
| Normal    | `#13131a`                  | `1px solid #3b3d52`               |
| Reach     | `rgba(255,158,100,0.06)`   | `1px solid rgba(255,158,100,0.2)` |
| Doom zone | `#13131a` (same as normal) | `1px solid #3b3d52`               |

### Key hint styling

| Mode                              | Key color | Label color |
| --------------------------------- | --------- | ----------- |
| Normal — navigation keys (`↑↓→←`) | `#c0caf5` | `#414868`   |
| Normal — depth brackets (`[]`)    | `#7dcfff` | `#414868`   |
| Normal — reach dot (`.`)          | `#ff9e64` | `#414868`   |
| Normal — path key (`P`)           | `#c0caf5` | `#414868`   |
| Normal — cart key (`C`)           | `#c0caf5` | `#414868`   |
| Normal — quit (`q`)               | `#c0caf5` | `#414868`   |
| Reach — all keys                  | `#ff9e64` | `#414868`   |
| Queue counter                     | `#f7768e` | —           |

### Normal mode hint layout

```
↑↓ navigate  → open  ← back  Space select  [] depth  .reach  P path  C cart  q quit
                                                                    {N} queued
```

### Reach mode hint layout

```
↑↓ browse  Enter jump  Space queue  ? check  [] depth        . or Esc retract  {N} queued
```

---

## 13. Reach mode — global visual shifts

When reach mode activates, multiple components change simultaneously:

| Component                    | Normal           | Reach                                                       |
| ---------------------------- | ---------------- | ----------------------------------------------------------- |
| **Left pane rows**           | normal colors    | freeze: dimColor, colors → `#3b4261` / `#252836`            |
| **Right pane bg**            | `#16161e`        | `#1e2a3a`                                                   |
| **Right pane border-left**   | transparent      | `rgba(255,158,100,0.2)`                                     |
| **Right pane header border** | `#3b3d52`        | `rgba(255,158,100,0.15)`                                    |
| **Status bar**               | normal bg/hints  | orange-tinted bg, all keys `#ff9e64`                        |
| **Status bar border**        | `#3b3d52`        | `rgba(255,158,100,0.2)`                                     |
| **Title bar**                | no badge         | REACH badge appears (`#ff9e64`, bold)                       |
| **Waterfall rows**           | no cursor column | `›`/`▸` cursor icon column appears; active row bg `#2a3f5f` |

---

## 14. Doom zone — global visual shifts

When the user navigates into a queued folder's subtree:

| Component           | Normal                                               | Doom zone                                               |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| **Doom banner**     | hidden                                               | visible (1 row, red-tinted, names ancestor)             |
| **Left pane icons** | `▸` / ` ` / `◉`                                      | `~` for all rows                                        |
| **Left pane text**  | normal colors                                        | `#3b4261` (frozen-like), dimColor                       |
| **Left pane bars**  | normal blue                                          | `#f7768e` dimColor (red, subdued)                       |
| **Left pane rows**  | + right-aligned `queued` label in `#414868` dimColor |
| **Space key**       | toggles selection                                    | disabled (no-op or flash banner)                        |
| **Status bar**      | normal                                               | same as normal (doom doesn't change status bar styling) |
