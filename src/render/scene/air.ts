// What hangs in the air of a setting: dust, embers, mist or falling ash.
// A few hundred soft points drifting over the board; cheap, and off on the low tier.

import * as THREE from 'three';
import type { Air } from '../biomes';
import { radialTexture } from '../materials';
import type { FogOfWar } from './fog';
import { rng } from '../../lib/math';

export class AirMotes {
  points: THREE.Points;
  private vel: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;

  constructor(private kind: Air, color: number, private w: number, private d: number, count: number, seed: number, fog: FogOfWar) {
    const r = rng(seed);
    const pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * w;
      pos[i * 3 + 1] = this.top() * r();
      pos[i * 3 + 2] = (r() - 0.5) * d;
      this.vel[i * 3] = (r() - 0.5) * 0.08;
      this.vel[i * 3 + 1] = kind === 'embers' ? 0.12 + r() * 0.3 : kind === 'ash' ? -0.05 - r() * 0.1 : (r() - 0.5) * 0.03;
      this.vel[i * 3 + 2] = (r() - 0.5) * 0.08;
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({
      map: radialTexture(),
      color,
      size: kind === 'mist' ? 1.5 : kind === 'embers' ? 0.045 : 0.035,
      transparent: true,
      opacity: kind === 'mist' ? 0.022 : kind === 'embers' ? 0.9 : 0.3,
      depthWrite: false,
      blending: kind === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: kind !== 'embers',
    });
    if (kind === 'embers') this.mat.color.multiplyScalar(2.2);
    // nothing drifts over what the heroes have not seen
    fog.apply(this.mat);
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.name = 'air';
    this.points.frustumCulled = false;
    this.points.userData.noAO = true;
    this.points.renderOrder = 3;
  }

  private top() {
    return this.kind === 'mist' ? 0.35 : 2.4;
  }

  update(dt: number, time: number) {
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const top = this.top();
    const hw = this.w / 2;
    const hd = this.d / 2;
    for (let i = 0; i < pos.count; i++) {
      const k = i * 3;
      // a slow shared drift, so the air seems to move as one
      a[k] += (this.vel[k] + Math.sin(time * 0.2 + i) * 0.02) * dt;
      a[k + 1] += this.vel[k + 1] * dt;
      a[k + 2] += (this.vel[k + 2] + Math.cos(time * 0.17 + i * 1.7) * 0.02) * dt;
      if (a[k + 1] > top) a[k + 1] = 0.02;
      else if (a[k + 1] < 0.02) a[k + 1] = top;
      if (a[k] > hw) a[k] = -hw;
      else if (a[k] < -hw) a[k] = hw;
      if (a[k + 2] > hd) a[k + 2] = -hd;
      else if (a[k + 2] < -hd) a[k + 2] = hd;
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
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
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const hw = this.w / 2;
    const hd = this.d / 2;
    // hot ash rises on the heat; cold ash settles
    const rise = heat > 0.5 ? -1 : 1;
    for (let i = 0; i < this.shown; i++) {
      const k = i * 3;
      a[k] += (this.vel[k] + Math.sin(time * 0.3 + i) * 0.03) * dt;
      a[k + 1] += this.vel[k + 1] * rise * dt;
      a[k + 2] += (this.vel[k + 2] + Math.cos(time * 0.23 + i * 1.3) * 0.03) * dt;
      if (a[k + 1] > 2.6) a[k + 1] = 0.02;
      else if (a[k + 1] < 0.02) a[k + 1] = 2.6;
      if (a[k] > hw) a[k] = -hw;
      else if (a[k] < -hw) a[k] = hw;
      if (a[k + 2] > hd) a[k + 2] = -hd;
      else if (a[k + 2] < -hd) a[k + 2] = hd;
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
