import React from "react";
import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import { Colors } from "../lib/colors.js";
import { fmtSize } from "../lib/format.js";
import { useDelete } from "../hooks/use-delete.js";
import type { TreeStore, DeleteTarget } from "../lib/tree.js";

interface DeletingScreenProps {
  treeStore: TreeStore;
  targets: DeleteTarget[];
  scanRoot: string;
  onComplete: (totalFreed: number, skipped: number) => void;
  onInterrupted: () => void;
}

export function DeletingScreen({
  treeStore,
  targets,
  scanRoot,
  onComplete,
  onInterrupted,
}: DeletingScreenProps) {
  const { 
    deletePhase, 
    deleteProgress, 
    deleteResult, 
    totalFreed, 
    error, 
    deleteLogs, 
    startDelete, 
    sigintWarning 
  } = useDelete(treeStore);

  // Start deletion on mount
  React.useEffect(() => {
    startDelete(targets, scanRoot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (deletePhase === "done" && deleteResult) {
      onComplete(deleteResult.totalFreed, deleteResult.skipped);
    } else if (deletePhase === "interrupted") {
      onInterrupted();
    }
  }, [deletePhase, deleteResult, onComplete, onInterrupted]);

  const displayPath =
    deleteProgress?.path && deleteProgress.path.length > 60
      ? "\u2026" + deleteProgress.path.slice(-59)
      : deleteProgress?.path ?? "";

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text color={Colors.textMuted} bold>
          ARTEMIS
        </Text>
        <Text color={Colors.red}> {"\u2500 DELETING"}</Text>
      </Box>

      <Box>
        <Text color={Colors.red}>
          <Spinner type="dots" />
        </Text>
        <Text color={Colors.textPrimary}> Deleting files...</Text>
      </Box>

      {deleteProgress && (
        <Box marginTop={1} flexDirection="column">
          <Text color={Colors.textDim}>
            Progress:{" "}
            <Text color={Colors.yellow}>
              {deleteProgress.current}/{deleteProgress.total}
            </Text>
          </Text>
          <Text color={Colors.textDim}>
            Freed: <Text color={Colors.green}>{fmtSize(totalFreed)}</Text>
          </Text>
        </Box>
      )}

      <Box marginTop={1}>
        <Text color={Colors.textMuted} wrap="truncate-end">
          {displayPath}
        </Text>
      </Box>

      {deleteLogs.length > 0 && (
        <Box marginTop={1} flexDirection="column">
          <Text color={Colors.red} bold>Errors:</Text>
          {deleteLogs.slice(-3).map((log, i) => (
            <Box key={i} marginLeft={2}>
              <Text color={Colors.red}>
                {"\u2715"} {log.path.split('/').pop()}: {log.message || log.reason}
              </Text>
            </Box>
          ))}
          {deleteLogs.length > 3 && (
            <Box marginLeft={2}>
              <Text color={Colors.textMuted}>
                ... and {deleteLogs.length - 3} more errors
              </Text>
            </Box>
          )}
        </Box>
      )}

      {sigintWarning && (
        <Box marginTop={1} borderStyle="single" borderColor={Colors.yellow}>
          <Text color={Colors.yellow} bold>
            {"\u26A0"} Deletion in progress. Press Ctrl+C again to force quit.
          </Text>
        </Box>
      )}

      {error && (
        <Box marginTop={1}>
          <Text color={Colors.red}>{error}</Text>
        </Box>
      )}
    </Box>
  );
}
