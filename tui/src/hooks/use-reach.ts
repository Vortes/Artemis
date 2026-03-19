import { useState, useCallback, useRef } from "react";
import type { WaterfallLine } from "./use-preview.js";

export interface UseReachResult {
  reaching: boolean;
  reachIdx: number;
  enterReach: () => void;
  exitReach: () => void;
  moveReachCursor: (delta: number, lines: WaterfallLine[]) => void;
  getReachedNodeId: (lines: WaterfallLine[]) => number | null;
  reachingRef: React.RefObject<boolean>;
  reachIdxRef: React.RefObject<number>;
}

export function useReach(): UseReachResult {
  const [reaching, setReaching] = useState(false);
  const [reachIdx, setReachIdx] = useState(0);
  const reachingRef = useRef(reaching);
  const reachIdxRef = useRef(reachIdx);
  reachingRef.current = reaching;
  reachIdxRef.current = reachIdx;

  const enterReach = useCallback(() => {
    setReaching(true);
    setReachIdx(0);
  }, []);

  const exitReach = useCallback(() => {
    setReaching(false);
    setReachIdx(0);
  }, []);

  const moveReachCursor = useCallback(
    (delta: number, lines: WaterfallLine[]) => {
      setReachIdx((prev) => {
        let next = prev + delta;
        // Skip summary lines
        while (next >= 0 && next < lines.length && lines[next].isSummary) {
          next += delta > 0 ? 1 : -1;
        }
        if (next < 0) return prev;
        if (next >= lines.length) return prev;
        return next;
      });
    },
    []
  );

  const getReachedNodeId = useCallback(
    (lines: WaterfallLine[]): number | null => {
      if (!reaching || reachIdx < 0 || reachIdx >= lines.length) return null;
      const line = lines[reachIdx];
      if (line.isSummary) return null;
      return line.nodeId;
    },
    [reaching, reachIdx]
  );

  return {
    reaching,
    reachIdx,
    enterReach,
    exitReach,
    moveReachCursor,
    getReachedNodeId,
    reachingRef,
    reachIdxRef,
  };
}
