import React from "react";
import { Box, Text } from "ink";
import { Colors, depthBarColors, depthTextColors } from "../lib/colors.js";
import { fmtSize, renderBar } from "../lib/format.js";
import type { WaterfallLine } from "../hooks/use-preview.js";

interface WaterfallRowProps {
  line: WaterfallLine;
  isReachCursor: boolean;
  isSelected: boolean;
  isDoomed: boolean;
  width: number;
}

export function WaterfallRow({
  line,
  isReachCursor,
  isSelected,
  isDoomed,
  width,
}: WaterfallRowProps) {
  const indent = line.depth * 2;
  const barWidth = 8;
  const sizeW = 8;
  const sizeStr = fmtSize(line.size);

  // Fixed right columns: 1 space + sizeW + 1 space + barWidth = sizeW + barWidth + 2
  const rightColumnsW = sizeW + barWidth + 2;
  // Name area: everything left after indent + icon(2) + right columns
  const nameW = Math.max(4, width - indent - 2 - rightColumnsW);

  if (line.isSummary) {
    const summaryNameW = Math.max(4, width - indent - rightColumnsW);
    return (
      <Box width={width} height={1} flexDirection="row">
        {indent > 0 && <Text>{" ".repeat(indent)}</Text>}
        <Box width={summaryNameW}>
          <Text wrap="truncate-end" color={Colors.textMuted} italic>
            {line.name}
          </Text>
        </Box>
        <Box width={sizeW + 1} justifyContent="flex-end">
          <Text color={Colors.textMuted} italic>{sizeStr.padStart(sizeW)}</Text>
          <Text> </Text>
        </Box>
        <Text color={Colors.bgBarEmpty}>{"\u28FF".repeat(barWidth)}</Text>
      </Box>
    );
  }

  const depthIdx = Math.min(line.depth, depthBarColors.length - 1);
  const ratio = line.parentSize > 0 ? line.size / line.parentSize : 0;
  const bar = renderBar(ratio, barWidth);
  const displayName = line.isDir ? line.name + "/" : line.name;

  // Determine colors
  let nameColor = depthTextColors[depthIdx];
  let barFilledColor = depthBarColors[depthIdx];
  let barEmptyColor = Colors.bgBarEmpty;

  // Icon
  let icon = " ";
  if (isReachCursor) {
    icon = line.isDir ? "\u25B8" : "\u203A"; // ▸ or ›
    nameColor = Colors.orange;
    barFilledColor = Colors.orange;
  }
  if (isSelected) {
    icon = "\u25C9"; // ◉
    nameColor = Colors.red;
  }
  if (isDoomed) {
    nameColor = Colors.textFrozen;
    barFilledColor = Colors.barFrozen;
  }

  const bgColor = isReachCursor ? Colors.bgReachHighlight : undefined;

  const truncatedName =
    displayName.length > nameW
      ? displayName.slice(0, nameW - 1) + "\u2026"
      : displayName;

  return (
    <Box width={width} height={1} flexDirection="row">
      {indent > 0 && <Text backgroundColor={bgColor}>{" ".repeat(indent)}</Text>}
      <Text
        backgroundColor={bgColor}
        color={isReachCursor ? Colors.orange : isSelected ? Colors.red : Colors.textMuted}
      >
        {icon}{" "}
      </Text>
      <Box width={nameW}>
        <Text
          wrap="truncate-end"
          backgroundColor={bgColor}
          color={nameColor}
          strikethrough={isSelected && !isDoomed}
        >
          {truncatedName}
        </Text>
      </Box>
      <Box width={sizeW + 1} justifyContent="flex-end">
        <Text backgroundColor={bgColor} color={isReachCursor ? Colors.yellow : Colors.textMuted}>
          {sizeStr.padStart(sizeW)}
        </Text>
        <Text backgroundColor={bgColor}> </Text>
      </Box>
      <Text color={barFilledColor} backgroundColor={bgColor}>{bar.filled}</Text>
      <Text color={barEmptyColor} backgroundColor={bgColor}>{bar.empty}</Text>
    </Box>
  );
}
