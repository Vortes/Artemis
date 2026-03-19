import React from "react";
import { Box, Text } from "ink";
import { Colors } from "../lib/colors.js";

interface DoomBannerProps {
  ancestorName: string;
}

export function DoomBanner({ ancestorName }: DoomBannerProps) {
  return (
    <Box width="100%" height={1}>
      <Text wrap="truncate-end" color={Colors.red} bold>
        {"\u2715"} Inside queued folder: {ancestorName} (Space to unqueue parent)
      </Text>
    </Box>
  );
}
