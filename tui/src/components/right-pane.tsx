import React from "react"
import { Box, Text } from "ink"
import { Colors } from "../lib/colors.js"
import { fmtSize } from "../lib/format.js"
import { WaterfallRow } from "./waterfall-row.js"
import type { WaterfallLine } from "../hooks/use-preview.js"
import { isUnderQueuedAncestor } from "../lib/tree.js"
import type { TreeStore, TreeNode } from "../lib/tree.js"

interface RightPaneProps {
	waterfallLines: WaterfallLine[]
	reaching: boolean
	reachIdx: number
	selected: Set<number>
	treeStore: TreeStore
	previewDepth: number
	highlightedNode: TreeNode | null
	width: number
	height: number
}

export function RightPane({
	waterfallLines,
	reaching,
	reachIdx,
	selected,
	treeStore,
	previewDepth,
	highlightedNode,
	width,
	height,
}: RightPaneProps) {
	// Header: folder name + size + depth indicator
	const folderName = highlightedNode
		? highlightedNode.isDir
			? highlightedNode.name + "/"
			: highlightedNode.name
		: ""
	const folderSize = highlightedNode ? fmtSize(highlightedNode.size) : ""
	const depthLabel = "d" + previewDepth

	return (
		<Box
			width={width}
			height={height}
			flexDirection="column"
		>
			<Box
				width={width}
				height={1}
				flexDirection="row"
			>
				<Box flexGrow={1}>
					<Text
						wrap="truncate-end"
						color={Colors.textPrimary}
						bold
					>
						{folderName}
					</Text>
				</Box>
				<Box>
					<Text color={Colors.textMuted}>{folderSize}</Text>
					<Text color={Colors.textMuted}> {depthLabel}</Text>
				</Box>
			</Box>
			{waterfallLines.slice(0, height - 1).map((line, i) => {
				const isReachCursor = reaching && i === reachIdx
				const isSelected = !line.isSummary && selected.has(line.nodeId)
				const isDoomed =
					!line.isSummary &&
					isUnderQueuedAncestor(line.nodeId, selected, treeStore.nodes)
				return (
					<WaterfallRow
						key={`${line.nodeId}-${i}`}
						line={line}
						isReachCursor={isReachCursor}
						isSelected={isSelected}
						isDoomed={isDoomed}
						width={width}
					/>
				)
			})}
		</Box>
	)
}
