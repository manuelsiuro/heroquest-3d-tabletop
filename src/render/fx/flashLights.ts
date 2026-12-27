// The effects' few point lights: each flash takes an idle one, or the dimmest.

import * as THREE from 'three';
import { clamp01 } from '../../lib/math';
import type { V3 } from './kit';

interface FlashState {
  peak: number;
  t: number;
  dur: number;
  hold: number;
  flicker: number;
  follow: V3 | null;
}

export class FlashLights {
  readonly lights: THREE.PointLight[] = [];
  /** Reduced motion: the lights hold steady instead of flickering. */
  steady = false;
  private st: FlashState[] = [];

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 6, 2);
      l.castShadow = false;
      l.name = `fx-flash-${i}`;
      this.lights.push(l);
      this.st.push({ peak: 0, t: 1, dur: 0, hold: 0, flicker: 0, follow: null });
    }
  }

  flash(at: V3, color: number, peak: number, dur: number, opts: { hold?: number; flicker?: number; follow?: V3 } = {}) {
    if (!this.lights.length) return;
    let best = 0;
    let bestI = Infinity;
    for (let i = 0; i < this.lights.length; i++) {
      const s = this.st[i];
      const idle = s.t >= s.dur;
      const v = idle ? -1 : this.lights[i].intensity;
      if (v < bestI) {
        bestI = v;
        best = i;
      }
    }
    const l = this.lights[best];
    l.color.setHex(color);
    l.position.copy(at);
    l.distance = 3 + Math.sqrt(peak) * 1.2;
    this.st[best] = { peak, t: 0, dur, hold: opts.hold ?? 0, flicker: opts.flicker ?? 0, follow: opts.follow ?? null };
  }

  update(dt: number) {
    for (let i = 0; i < this.lights.length; i++) {
      const s = this.st[i];
      const l = this.lights[i];
      if (s.t >= s.dur) {
        l.intensity = 0;
        continue;
      }
      s.t += dt;
      if (s.follow) l.position.copy(s.follow);
      const attack = clamp01(s.t / 0.04);
      const decay = s.t < s.hold ? 1 : Math.pow(1 - clamp01((s.t - s.hold) / Math.max(0.01, s.dur - s.hold)), 2);
      const fl = s.flicker > 0 && !this.steady ? 1 - s.flicker * Math.random() : 1;
      l.intensity = s.peak * attack * decay * fl;
    }
  }

  dispose() {
    for (const l of this.lights) {
      l.removeFromParent();
      l.dispose();
    }
  }
}
