// One reduced-motion switch for every model module: set pieces, props, decor, terrain and flames
// calm what moves a lot (shakes, spins, sways, particle storms); states and key moments still read.

import type * as THREE from 'three';

let reduced = false;

export function setModelsReducedMotion(v: boolean) {
  reduced = v;
}

export function modelsReducedMotion(): boolean {
  return reduced;
}

/** Where the blow lands in an attack clip that says nothing itself, as a share of the clip. */
export const STRIKE_AT = 0.6;

/** The bones that carry a figure about, not the ones it strikes with. */
const CARRIERS = /leg|shin|foot|tail|cape|root|base|wing/i;
const STEPS = 100;

/**
 * When a clip's gesture arrives (a blade or claw at its target, a shaft let go), as a share of the clip:
 * the end of the fastest forward stroke of arms, body, head or jaw. The first claw of a flurry comes well
 * before a hammer. The wind-up before `from` and the return after `to` (shares of the clip) are left out.
 */
export function beatOf(clip: THREE.AnimationClip, from = 0.26, to = 0.72): number {
  const tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') && !CARRIERS.test(t.name));
  const speed = new Float32Array(STEPS + 1);
  const first = Math.round(from * STEPS);
  const last = Math.round(to * STEPS);
  for (const track of tracks) {
    // (createInterpolant is there on every track, though its type leaves it out)
    const at = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant();
    let was: number[] | null = null;
    for (let i = first - 1; i <= last; i++) {
      const q = Array.from(at.evaluate((i / STEPS) * clip.duration));
      if (was) speed[i] = Math.max(speed[i], 2 * Math.acos(Math.min(1, Math.abs(q[0] * was[0] + q[1] * was[1] + q[2] * was[2] + q[3] * was[3]))));
      was = q;
    }
  }
  let peak = first;
  for (let i = first; i <= last; i++) if (speed[i] > speed[peak] + 1e-6) peak = i;
  if (speed[peak] < 0.01) return STRIKE_AT;
  // it has arrived when it slows to half
  let end = peak;
  while (end < last && speed[end + 1] > speed[peak] * 0.5) end++;
  return end / STEPS;
}

/** The swing's drive for a blow that lands at `at`: a short draw back, a fast drive to full reach as it lands, a slow return. */
export function lungeAt(k: number, at = STRIKE_AT): number {
  if (k <= 0 || k >= 1) return 0;
  const smooth = (x: number, a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const back = at * 0.6;
  if (k < at) return -0.3 * smooth(k, 0, back) + 1.3 * smooth(k, back, at);
  return 1 - smooth(k, at + 0.08, 1);
}

/** A door's or a lid's way from shut (0) to open (1): `state` moved `step` closer to `target`. */
export const towards = (state: number, target: number, step: number): number =>
  target > state ? Math.min(target, state + step) : Math.max(target, state - step);
