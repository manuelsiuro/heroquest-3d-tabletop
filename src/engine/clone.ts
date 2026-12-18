/**
 * A deep copy of the game state. The state is plain data (what a save stores: objects, arrays,
 * numbers, strings, booleans, null), and copying it by hand is several times faster than
 * structuredClone, which matters on a big floor (the explored list alone is one entry a tile).
 */
export function cloneState<T>(v: T): T {
  if (Array.isArray(v)) {
    const n = v.length;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const x = v[i];
      out[i] = x !== null && typeof x === 'object' ? cloneState(x) : x;
    }
    return out as T;
  }
  const out: Record<string, unknown> = {};
  for (const k in v as Record<string, unknown>) {
    const x = (v as Record<string, unknown>)[k];
    out[k] = x !== null && typeof x === 'object' ? cloneState(x) : x;
  }
  return out as T;
}
