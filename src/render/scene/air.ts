// What hangs in the air of a setting: dust, embers, mist, falling ash or the day's rain.
// A few hundred soft points drifting over the board; cheap, and off on the low tier.

import * as THREE from 'three';
import type { Air } from '../biomes';
import { canvasTexture, makeCanvas } from '../canvas';
import { radialTexture } from '../materials';
import type { FogOfWar } from './fog';
import { rng } from '../../lib/math';

/** Each air's motes: how high they drift, their rise (one draw of the seeded random), size, opacity, whether they glow, how many more there are of them, and the wind that drives them (tiles a second along x and z). */
const AIR: Record<Air, { top: number; rise: (r: () => number) => number; size: number; opacity: number; glow?: boolean; many?: number; wind?: [number, number]; streak?: true }> = {
  dust: { top: 2.4, rise: (r) => (r() - 0.5) * 0.03, size: 0.035, opacity: 0.3 },
  embers: { top: 2.4, rise: (r) => 0.12 + r() * 0.3, size: 0.045, opacity: 0.9, glow: true },
  mist: { top: 0.35, rise: (r) => (r() - 0.5) * 0.03, size: 1.5, opacity: 0.022 },
  leaves: { top: 2.6, rise: (r) => -0.06 - r() * 0.12, size: 0.05, opacity: 0.8 },
  snow: { top: 3.2, rise: (r) => -0.16 - r() * 0.2, size: 0.05, opacity: 0.85 },
  rain: { top: 3.4, rise: (r) => -5 - r() * 2, size: 0.5, opacity: 0.75, many: 4, streak: true },
  drizzle: { top: 3, rise: (r) => -2.6 - r() * 1.2, size: 0.24, opacity: 0.6, many: 3, streak: true },
  ash: { top: 2.4, rise: (r) => -0.05 - r() * 0.1, size: 0.035, opacity: 0.3 },
  sand: { top: 1.5, rise: (r) => (r() - 0.5) * 0.5, size: 0.05, opacity: 0.6, many: 6, wind: [3.4, 1.5] },
  flurry: { top: 1.3, rise: (r) => -0.05 - r() * 0.12, size: 0.04, opacity: 0.75, wind: [0.7, 0.3] },
  spray: { top: 1.8, rise: (r) => (r() - 0.6) * 0.2, size: 0.03, opacity: 0.4, wind: [-0.4, -0.3] },
  spores: { top: 2.4, rise: (r) => (r() - 0.4) * 0.08, size: 0.05, opacity: 0.55 },
  fireflies: { top: 1.5, rise: (r) => (r() - 0.5) * 0.12, size: 0.075, opacity: 0.85, glow: true, many: 0.6 },
};

/** A falling drop: a thin streak, fading upwards. */
function streakTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64);
  const fade = g.createLinearGradient(0, 6, 0, 58);
  fade.addColorStop(0, 'rgba(255,255,255,0)');
  fade.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = fade;
  g.fillRect(30, 6, 4, 52);
  return canvasTexture(c);
}

/** A slow shared sway, so the air seems to move as one: amplitude, x and z frequencies, phase step per point. */
interface Sway {
  amp: number;
  fx: number;
  fz: number;
  phase: number;
}

/**
 * Moves the first `n` points by their velocities (`rise` scales the vertical one) plus the
 * shared sway, wrapping round a box w × d centred on (cx, cz), from 0.02 up to `top`: the board,
 * or on a big board a window that follows the view (a mote left behind comes round in front).
 */
function drift(pos: THREE.BufferAttribute, vel: Float32Array, n: number, dt: number, time: number, w: number, d: number, top: number, sway: Sway, rise = 1, cx = 0, cz = 0) {
  const a = pos.array as Float32Array;
  const hw = w / 2;
  const hd = d / 2;
  const wrap = (v: number, lo: number, span: number) => lo + ((((v - lo) % span) + span) % span);
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    a[k] += (vel[k] + Math.sin(time * sway.fx + i) * sway.amp) * dt;
    a[k + 1] += vel[k + 1] * rise * dt;
    a[k + 2] += (vel[k + 2] + Math.cos(time * sway.fz + i * sway.phase) * sway.amp) * dt;
    if (a[k + 1] > top) a[k + 1] = 0.02;
    else if (a[k + 1] < 0.02) a[k + 1] = top;
    if (a[k] > cx + hw || a[k] < cx - hw) a[k] = wrap(a[k], cx - hw, w);
    if (a[k + 2] > cz + hd || a[k + 2] < cz - hd) a[k + 2] = wrap(a[k + 2], cz - hd, d);
  }
  pos.needsUpdate = true;
}

const AIR_SWAY: Sway = { amp: 0.02, fx: 0.2, fz: 0.17, phase: 1.7 };
const ASH_SWAY: Sway = { amp: 0.03, fx: 0.3, fz: 0.23, phase: 1.3 };

export class AirMotes {
  points: THREE.Points;
  private vel: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;
  /** Its own picture, when it is not the shared soft dot. */
  private streak: THREE.Texture | null = null;

  private top: number;
  /** The centre of the box the motes drift in (see follow). */
  private cx = 0;
  private cz = 0;

  constructor(kind: Air, color: number, private w: number, private d: number, count: number, seed: number, fog: FogOfWar) {
    const def = AIR[kind];
    this.top = def.top;
    count = Math.round(count * (def.many ?? 1));
    if (def.streak) this.streak = streakTexture();
    const r = rng(seed);
    const [wx, wz] = def.wind ?? [0, 0];
    const pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * w;
      pos[i * 3 + 1] = this.top * r();
      pos[i * 3 + 2] = (r() - 0.5) * d;
      this.vel[i * 3] = (r() - 0.5) * 0.08 + wx * (0.7 + (i % 7) * 0.1);
      this.vel[i * 3 + 1] = def.rise(r);
      this.vel[i * 3 + 2] = (r() - 0.5) * 0.08 + wz * (0.7 + (i % 5) * 0.12);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({
      map: this.streak ?? radialTexture(),
      color,
      size: def.size,
      transparent: true,
      opacity: def.opacity,
      depthWrite: false,
      blending: def.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: !def.glow,
    });
    if (def.glow) this.mat.color.multiplyScalar(2.2);
    // nothing drifts over what the heroes have not seen
    fog.apply(this.mat);
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.name = 'air';
    this.points.frustumCulled = false;
    this.points.userData.noAO = true;
    this.points.renderOrder = 3;
  }

  update(dt: number, time: number) {
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    drift(pos, this.vel, pos.count, dt, time, this.w, this.d, this.top, AIR_SWAY, 1, this.cx, this.cz);
  }

  /** A big board: the motes fill a window round (x, z) instead of the whole board. */
  follow(x: number, z: number) {
    this.cx = x;
    this.cz = z;
  }

  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
    this.streak?.dispose();
  }
}

/**
 * Ash the Ash Tide carries: none while the tide is low, more and more as it rises, glowing
 * ember-red at its height. `set(amount, heat)` with both 0..1; only the shown points move.
 */
export class TideAsh {
  points: THREE.Points;
  private vel: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;
  private shown = 0;
  private readonly grey = new THREE.Color(0xa49a8e);
  private readonly hot = new THREE.Color(0xff4a14).multiplyScalar(2.4);
  private cx = 0;
  private cz = 0;

  constructor(private w: number, private d: number, private max: number, seed: number, fog: FogOfWar) {
    const r = rng(seed);
    const pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) {
      pos[i * 3] = (r() - 0.5) * w;
      pos[i * 3 + 1] = 2.6 * r();
      pos[i * 3 + 2] = (r() - 0.5) * d;
      this.vel[i * 3] = (r() - 0.5) * 0.1;
      this.vel[i * 3 + 1] = -0.08 - r() * 0.14;
      this.vel[i * 3 + 2] = (r() - 0.5) * 0.1;
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.PointsMaterial({
      map: radialTexture(),
      color: this.grey.clone(),
      size: 0.04,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    // nothing drifts over what the heroes have not seen
    fog.apply(this.mat);
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.name = 'tide-ash';
    this.points.frustumCulled = false;
    this.points.userData.noAO = true;
    this.points.renderOrder = 3;
    this.points.visible = false;
  }

  set(amount: number, heat: number) {
    const n = Math.round(this.max * Math.min(1, Math.max(0, amount)));
    if (n !== this.shown) {
      this.shown = n;
      this.geo.setDrawRange(0, n);
    }
    this.points.visible = n > 0;
    this.mat.color.copy(this.grey).lerp(this.hot, heat);
    this.mat.opacity = 0.55 + 0.4 * heat;
    this.mat.size = 0.05 + 0.02 * heat;
  }

  update(dt: number, time: number, heat: number) {
    if (!this.shown) return;
    // hot ash rises on the heat; cold ash settles
    drift(this.geo.getAttribute('position') as THREE.BufferAttribute, this.vel, this.shown, dt, time, this.w, this.d, 2.6, ASH_SWAY, heat > 0.5 ? -1 : 1, this.cx, this.cz);
  }

  /** A big board: the ash fills a window round (x, z) instead of the whole board. */
  follow(x: number, z: number) {
    this.cx = x;
    this.cz = z;
  }

  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
