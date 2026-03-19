import React from "react";
import { Box, Text } from "ink";
import { Colors } from "../lib/colors.js";
import { fmtSize, renderBar } from "../lib/format.js";
import type { TreeNode } from "../lib/tree.js";

interface LeftRowProps {
  node: TreeNode;
  isHighlighted: boolean;
  isSelected: boolean;
  isFrozen: boolean;
  isDoomed: boolean;
  parentSize: number;
  width: number;
}

export function LeftRow({
  node,
  isHighlighted,
  isSelected,
  isFrozen,
  isDoomed,
  parentSize,
  width,
}: LeftRowProps) {
  const barWidth = 8;
  const sizeStr = fmtSize(node.size);
  const ratio = parentSize > 0 ? node.size / parentSize : 0;
  const bar = renderBar(ratio, barWidth);
  const displayName = node.isDir ? node.name + "/" : node.name;

  // Icon: ▸ for all directories, ◉ for selected, ~ for doomed
  let icon = "  ";
  if (isDoomed) {
    icon = "~ ";
  } else if (isSelected) {
    icon = "\u25C9 "; // ◉
  } else if (node.isDir) {
    icon = "\u25B8 "; // ▸
  }

  // Colors based on state
  let nameColor: string = node.isDir ? Colors.accentDim : Colors.textDim;
  let sizeColor: string = Colors.textMuted;
  let barFilledColor: string = Colors.barDim;
  let barEmptyColor: string = Colors.bgBarEmpty;
  let bgColor: string | undefined = undefined;
  let bold = false;

  if (isFrozen) {
    nameColor = Colors.textFrozen;
    sizeColor = Colors.textFrozen;
    barFilledColor = Colors.barFrozen;
    barEmptyColor = Colors.bgBarEmpty;
    if (isHighlighted) bgColor = Colors.bgFrozenHighlight;
  } else if (isDoomed) {
    nameColor = Colors.textFrozen;
    sizeColor = Colors.textFrozen;
    barFilledColor = Colors.red;
    barEmptyColor = Colors.bgBarEmpty;
  } else if (isSelected) {
    nameColor = Colors.textDim;
    bgColor = Colors.bgSelected;
    barEmptyColor = Colors.bgBarEmpty;
  } else if (isHighlighted) {
    nameColor = node.isDir ? Colors.accent : Colors.textPrimary;
    sizeColor = Colors.yellow;
    barFilledColor = Colors.barFull;
    barEmptyColor = Colors.bgBarEmpty;
    bgColor = Colors.bgHighlight;
    bold = true;
  }

  // Calculate name width
  const iconW = 2;
  const sizeW = 8;
  const barW = barWidth + 1;
  const nameW = Math.max(4, width - iconW - sizeW - barW - 2);

  const truncatedName =
    displayName.length > nameW
      ? displayName.slice(0, nameW - 1) + "\u2026"
      : displayName;

  return (
    <Box width={width} height={1} flexDirection="row">
      <Text
        wrap="truncate-end"
        backgroundColor={bgColor}
        color={isSelected ? Colors.red : isHighlighted ? Colors.accent : Colors.textMuted}
      >
        {icon}
      </Text>
      <Box width={nameW}>
        <Text
          wrap="truncate-end"
          color={nameColor}
          bold={bold}
          backgroundColor={bgColor}
        >
          {truncatedName}
        </Text>
      </Box>
      <Box width={sizeW} justifyContent="flex-end">
        <Text wrap="truncate-end" color={sizeColor} backgroundColor={bgColor}>
          {sizeStr.padStart(sizeW)}
        </Text>
      </Box>
      <Text backgroundColor={bgColor}>
        {" "}
      </Text>
      <Text wrap="truncate-end" color={barFilledColor} dimColor={isDoomed} backgroundColor={bgColor}>
        {bar.filled}
      </Text>
      <Text wrap="truncate-end" color={barEmptyColor} dimColor={isDoomed} backgroundColor={bgColor}>
        {bar.empty}
      </Text>
    </Box>
  );
}
