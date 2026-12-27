// Generic immutable undo/redo history with optional brush-stroke coalescing.

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  lastCoalesceKey: string | null;
}

const DEFAULT_LIMIT = 100;

export function createHistory<T>(initial: T): History<T> {
  return { past: [], present: initial, future: [], lastCoalesceKey: null };
}

export function pushHistory<T>(
  h: History<T>,
  next: T,
  opts: { coalesceKey?: string; limit?: number } = {}
): History<T> {
  if (Object.is(h.present, next)) return h;
  const limit = opts.limit ?? DEFAULT_LIMIT;
  if (opts.coalesceKey && opts.coalesceKey === h.lastCoalesceKey && h.past.length > 0) {
    return {
      past: h.past,
      present: next,
      future: [],
      lastCoalesceKey: opts.coalesceKey,
    };
  }
  const past = h.past.length >= limit ? [...h.past.slice(h.past.length - limit + 1), h.present] : [...h.past, h.present];
  return {
    past,
    present: next,
    future: [],
    lastCoalesceKey: opts.coalesceKey ?? null,
  };
}

export function resetCoalesce<T>(h: History<T>): History<T> {
  if (h.lastCoalesceKey === null) return h;
  return { ...h, lastCoalesceKey: null };
}

export function undoHistory<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h;
  const prev = h.past[h.past.length - 1];
  return {
    past: h.past.slice(0, -1),
    present: prev,
    future: [h.present, ...h.future],
    lastCoalesceKey: null,
  };
}

export function redoHistory<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h;
  const next = h.future[0];
  return {
    past: [...h.past, h.present],
    present: next,
    future: h.future.slice(1),
    lastCoalesceKey: null,
  };
}

export function canUndo<T>(h: History<T>): boolean {
  return h.past.length > 0;
}

export function canRedo<T>(h: History<T>): boolean {
  return h.future.length > 0;
}

/** Goes back (steps < 0) or forward several steps at once. */
export function jumpHistory<T>(h: History<T>, steps: number): History<T> {
  let next = h;
  for (let i = 0; i < Math.abs(steps); i++) next = steps < 0 ? undoHistory(next) : redoHistory(next);
  return next;
}
