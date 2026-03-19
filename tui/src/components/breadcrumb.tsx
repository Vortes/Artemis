import React from "react"
import { Box, Text, useStdout } from "ink"
import { Colors } from "../lib/colors.js"
import { fmtSize } from "../lib/format.js"
import type { TreeStore } from "../lib/tree.js"

interface BreadcrumbProps {
	navStack: number[]
	treeStore: TreeStore
	reaching: boolean
	selectedCount: number
}

export function Breadcrumb({ navStack, treeStore, reaching, selectedCount }: BreadcrumbProps) {
	const { stdout } = useStdout()
	const columns = stdout?.columns ?? 80

	const segments: string[] = []
	for (const nodeId of navStack) {
		const node = treeStore.nodes.get(nodeId)
		if (!node) continue
		if (node.parentId === -1) {
			const root =
				treeStore.scanRoot === "/System/Volumes/Data"
					? "Macintosh HD"
					: treeStore.scanRoot
			segments.push(root)
		} else {
			segments.push(node.name)
		}
	}

	// Current dir size
	const currentId = navStack[navStack.length - 1]
	const currentNode = treeStore.nodes.get(currentId)
	const currentSize = currentNode ? fmtSize(currentNode.size) : ""

	// Estimate right side width (badges + size)
	const rightW = (reaching ? 7 : 0) + (selectedCount > 0 ? String(selectedCount).length + 9 : 0) + currentSize.length + 1

	// Available width for the path
	const availW = columns - rightW

	// Build full path string to measure
	const fullPath = segments.join(" / ")

	// Only collapse if the full path overflows
	let displaySegments: string[]
	if (fullPath.length <= availW) {
		displaySegments = segments
	} else if (segments.length <= 3) {
		displaySegments = segments
	} else if (segments.length <= 5) {
		displaySegments = [
			segments[0],
			segments[1],
			"..",
			segments[segments.length - 1],
		]
	} else {
		displaySegments = [
			segments[0],
			`..${segments.length - 2}..`,
			segments[segments.length - 2],
			segments[segments.length - 1],
		]
	}

	return (
		<Box width="100%" height={1} flexDirection="row">
			<Box flexGrow={1}>
				<Text wrap="truncate-end">
					{displaySegments.map((seg, i) => {
						const isLast = i === displaySegments.length - 1
						return (
							<React.Fragment key={i}>
								{i > 0 && <Text color={Colors.textMuted}> / </Text>}
								<Text color={isLast ? Colors.accent : Colors.textMuted}>
									{seg}
								</Text>
							</React.Fragment>
						)
					})}
				</Text>
			</Box>
			<Box>
				{reaching && (
					<Text color={Colors.orange} bold>
						{" REACH "}
					</Text>
				)}
				{selectedCount > 0 && (
					<Text color={Colors.red}>
						{" "}{selectedCount} queued{" "}
					</Text>
				)}
				<Text color={Colors.textDim}>{currentSize}</Text>
			</Box>
		</Box>
	)
}
