// Small pure helpers shared by the renderer, the interface and the engine: clamping, easing
// curves, seeded random numbers, value noise and a string hash. No imports, so any module can
// use them without creating an import cycle.

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** 0 → 1 as t goes from a to b (clamped). */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/** Smoothstep on 0..1 (not clamped): t²(3 − 2t). */
export const smooth01 = (t: number) => t * t * (3 - 2 * t);

/** Smoothstep between edges e0 and e1 (clamped). */
export const smoothstep = (e0: number, e1: number, x: number) => smooth01(clamp01((x - e0) / (e1 - e0)));

/** Quadratic ease-in, clamped. */
export const easeInQuad = (x: number) => clamp01(x) * clamp01(x);

/** Cubic ease-out, clamped. */
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** Ease-out that overshoots a little, then settles (clamped input). */
export const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp01(x) - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
};

/** A random number in [a, b) from Math.random (looks only, never the rules). */
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** A random element of `arr` from Math.random (looks only). */
export const pickRandom = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** One step of mulberry32: the state after `a`. */
export const mulberryStep = (a: number) => (a + 0x6d2b79f5) | 0;

/** The number in [0, 1) mulberry32 gives for the state `a` (just stepped to). */
export function mulberryOut(a: number): number {
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A seeded generator (mulberry32) of numbers in [0, 1): the same seed gives the same sequence. */
export function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = mulberryStep(a);
    return mulberryOut(a);
  };
}

/** FNV-1a hash of a string, as an unsigned 32-bit number. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A hash of a lattice point, in [0, 1). */
function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Smooth 3D value noise in 0..1. */
export function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
