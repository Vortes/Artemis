import React from "react"
import { Box, Text } from "ink"
import { Colors } from "../lib/colors.js"

interface StatusBarProps {
	reaching: boolean
	flashMsg?: string | null
}

function KeyHint({
	keyChar,
	label,
	reaching,
}: {
	keyChar: string
	label: string
	reaching: boolean
}) {
	return (
		<Text>
			<Text color={reaching ? Colors.orange : Colors.textPrimary}>
				{keyChar}
			</Text>
			<Text color={Colors.textMuted}> {label}  </Text>
		</Text>
	)
}

export function StatusBar({ reaching, flashMsg }: StatusBarProps) {
	if (reaching) {
		return (
			<Box width="100%" height={1} flexDirection="row">
				<Box flexGrow={1}>
					<Text wrap="truncate-end">
						<KeyHint keyChar={"↑↓"} label="browse" reaching={true} />
						<KeyHint keyChar="Enter" label="jump" reaching={true} />
						<KeyHint keyChar="Space" label="queue" reaching={true} />
						<KeyHint keyChar="o" label="open" reaching={true} />
						<KeyHint keyChar="y" label="copy" reaching={true} />
						<KeyHint keyChar="[]" label="depth" reaching={true} />
						<KeyHint keyChar="Esc" label="exit" reaching={true} />
					</Text>
				</Box>
				{flashMsg && (
					<Box>
						<Text color={Colors.green}>{flashMsg}</Text>
					</Box>
				)}
			</Box>
		)
	}

	return (
		<Box width="100%" height={1} flexDirection="row">
			<Box flexGrow={1}>
				<Text wrap="truncate-end">
					<KeyHint keyChar={"↑↓"} label="navigate" reaching={false} />
					<KeyHint keyChar={"→"} label="open" reaching={false} />
					<KeyHint keyChar={"←"} label="back" reaching={false} />
					<KeyHint keyChar="Space" label="select" reaching={false} />
					<KeyHint keyChar="o" label="finder" reaching={false} />
					<KeyHint keyChar="y" label="copy" reaching={false} />
					<KeyHint keyChar="[/]" label="depth" reaching={false} />
				</Text>
			</Box>
			<Box>
				{flashMsg ? (
					<Text color={Colors.green}>{flashMsg}</Text>
				) : (
					<Text color={Colors.textMuted}>
						<Text color={Colors.textPrimary}>.</Text> reach into preview
					</Text>
				)}
			</Box>
		</Box>
	)
}
