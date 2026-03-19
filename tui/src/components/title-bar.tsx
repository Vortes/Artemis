import React from "react";
import { Box, Text } from "ink";
import { Colors } from "../lib/colors.js";

interface TitleBarProps {
  reaching: boolean;
  selectedCount: number;
}

export function TitleBar({ reaching, selectedCount }: TitleBarProps) {
  return (
    <Box width="100%" height={1} flexDirection="row">
      <Box flexGrow={1}>
        <Text color={Colors.textMuted} bold>
          ARTEMIS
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
            {" "}{selectedCount} queued
          </Text>
        )}
      </Box>
    </Box>
  );
}
