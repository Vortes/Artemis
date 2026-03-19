import React from "react";
import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import { Colors } from "../lib/colors.js";
import { fmtSize } from "../lib/format.js";
import { useScanner, type ScanPhase, type ScanProgress } from "../hooks/use-scanner.js";
import type { TreeStore } from "../lib/tree.js";

interface ScanningScreenProps {
  scanPath: string;
  onComplete: (treeStore: TreeStore) => void;
  onError: (msg: string) => void;
}

export function ScanningScreen({ scanPath, onComplete, onError }: ScanningScreenProps) {
  const { progress, treeStore, scanPhase, error, nodeCount } = useScanner(scanPath);

  React.useEffect(() => {
    if (scanPhase === "done") {
      onComplete(treeStore);
    } else if (scanPhase === "error" && error) {
      onError(error);
    }
  }, [scanPhase, error, treeStore, onComplete, onError]);

  // Truncate the path for display
  const displayPath =
    progress.path.length > 60
      ? "\u2026" + progress.path.slice(-59)
      : progress.path;

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text color={Colors.textMuted} bold>
          ARTEMIS
        </Text>
      </Box>

      <Box>
        <Text color={Colors.accent}>
          <Spinner type="dots" />
        </Text>
        <Text color={Colors.textPrimary}> Scanning {scanPath}</Text>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text color={Colors.textDim}>
          Files found: <Text color={Colors.yellow}>{progress.files.toLocaleString()}</Text>
        </Text>
        <Text color={Colors.textDim}>
          Bytes scanned: <Text color={Colors.yellow}>{fmtSize(progress.scanned)}</Text>
        </Text>
        <Text color={Colors.textDim}>
          Tree nodes: <Text color={Colors.yellow}>{nodeCount.toLocaleString()}</Text>
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={Colors.textMuted} wrap="truncate-end">
          {displayPath}
        </Text>
      </Box>

      {error && (
        <Box marginTop={1}>
          <Text color={Colors.red}>{error}</Text>
        </Box>
      )}
    </Box>
  );
}
