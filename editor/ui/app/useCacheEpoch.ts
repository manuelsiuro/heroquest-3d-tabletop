import { useEffect, useRef, useState } from 'react';

/** Counts the times a big 3D view closed: it frees the models it shared with the tools' preview, which loads them again. */
export function useCacheEpoch(stage: 'pane' | 'playtest' | null): number {
  const [epoch, setEpoch] = useState(0);
  const was = useRef(stage);
  useEffect(() => {
    if (was.current && was.current !== stage) setEpoch((n) => n + 1);
    was.current = stage;
  }, [stage]);
  return epoch;
}
