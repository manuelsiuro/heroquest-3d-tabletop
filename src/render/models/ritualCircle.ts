// The ritual circle a cultist chants over.

import * as THREE from 'three';
import { Rate } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { clamp01, rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { ownTex } from './kitCache';
import { base, budget, decal, decalMaterial, disposeBase, fxEmber, fxSmoke, fxSpark, poolOf, scorchTex, tickBase, type SetPiece } from './pieceKit';
import { crackTex, ringTex } from './setpieceKit';

export interface RitualCircleProp extends SetPiece {
  light: LightAnchor;
  /** 0 (faint, dormant) … 1 (blazing, about to complete): brightness, cinder rate and light ease towards it. */
  progress(p: number): void;
  /** ~1.2 s: the circle cracks, flares, sputters and fades to a scorched ring. */
  break(): Promise<void>;
  /** Whole again at progress 0 (previews). */
  reset(): void;
}

function runeCircleTex(): THREE.Texture {
  // an original rune circle: double ring, seven angular marks, a seven-point star {7/3}, a core ring
  return ownTex('sp:runes', 512, (c, s) => {
    const r = rng(1337);
    const C = s / 2;
    c.translate(C, C);
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    const ring = (rad: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, rad, 0, Math.PI * 2);
      c.stroke();
    };
    ring(C * 0.95, 6);
    ring(C * 0.78, 4);
    ring(C * 0.3, 4);
    // seven-point star polygon
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * C * 0.76;
      const y = Math.sin(a) * C * 0.76;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    // angular glyphs in the band between the rings
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2 + Math.PI / 7;
      c.save();
      c.rotate(a + Math.PI / 2);
      c.translate(0, -C * 0.865);
      c.lineWidth = 3.5;
      c.beginPath();
      const strokes = 3 + Math.floor(r() * 3);
      c.moveTo(-10, 12);
      for (let k = 0; k < strokes; k++) c.lineTo((r() - 0.5) * 22, (r() - 0.5) * 22);
      c.stroke();
      c.beginPath();
      c.arc((r() - 0.5) * 10, (r() - 0.5) * 10, 3, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // tick marks on the outer ring
      for (let j = 0; j < 4; j++) {
        const b = a + (j - 1.5) * 0.09;
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(Math.cos(b) * C * 0.95, Math.sin(b) * C * 0.95);
        c.lineTo(Math.cos(b) * C * 0.99, Math.sin(b) * C * 0.99);
        c.stroke();
      }
    }
    // dots at the star's points and a core mark
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.arc(Math.cos(a) * C * 0.76, Math.sin(a) * C * 0.76, 7, 0, Math.PI * 2);
      c.fill();
    }
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, -C * 0.18);
    c.lineTo(C * 0.12, C * 0.1);
    c.lineTo(-C * 0.12, C * 0.1);
    c.closePath();
    c.stroke();
  });
}

/** The runes' colour, dormant and blazing. */
const DIM = new THREE.Color('#c8361e');
const HOT = new THREE.Color('#ff8a3a');

export function createRitualCircle(quality: Quality = 'medium'): RitualCircleProp {
  const b = base('ritual_circle');
  const ashMat = decalMaterial(scorchTex(), '#ffffff', false, 0.55);
  const runeMat = decalMaterial(runeCircleTex(), '#c8361e', true, 1);
  const crackMat = decalMaterial(crackTex(23), '#ffb347', true, 0);
  const glowMat = decalMaterial(ringTex(), '#ff4a1a', true, 0.3);
  b.owned.push(ashMat, runeMat, crackMat, glowMat);
  b.root.add(decal(1.0, ashMat, 0.003, 1));
  const glow = decal(1.05, glowMat, 0.005, 2);
  b.root.add(glow);
  const runes = decal(0.9, runeMat, 0.007, 3);
  b.root.add(runes);
  const cracks = decal(0.95, crackMat, 0.009, 4);
  b.root.add(cracks);
  const add = poolOf(b, 220, 'add');
  const norm = poolOf(b, 60, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.25, 0), color: 0xff4a2a, intensity: 0.2, flicker: 0.3 };
  let target = 0;
  let p = 0;
  let fade = 1;
  let broken = false;
  let flick = 0;
  const cinders = new Rate();
  return {
    root: b.root,
    light,
    progress(v) {
      target = clamp01(v);
    },
    reset() {
      b.tasks.cancel();
      broken = false;
      fade = 1;
      target = p = 0;
      flick = 0;
      crackMat.opacity = 0;
      ashMat.opacity = 0.55;
    },
    break() {
      if (broken || b.tasks.busy) return Promise.resolve();
      broken = true;
      const q = budget(quality);
      for (let i = 0; i < 30 * q + 5; i++) {
        const a = rand(0, Math.PI * 2);
        fxSpark(add, Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4, Math.cos(a) * rand(0.5, 2), rand(0.4, 1.6), Math.sin(a) * rand(0.5, 2), 0.5);
      }
      for (let i = 0; i < 14 * q + 3; i++) fxSmoke(norm, rand(-0.35, 0.35), 0.05, rand(-0.35, 0.35), 0.8, 0.06, 0.6);
      return b.tasks.play(1.25, (k) => {
        crackMat.opacity = k < 0.15 ? k / 0.15 : 1 - span(k, 0.4, 1);
        flick = modelsReducedMotion() ? 0 : (1 - k) * (Math.random() < 0.5 ? 1 : 0);
        fade = 1 - smooth01(span(k, 0.15, 0.9));
        ashMat.opacity = 0.55 + 0.25 * span(k, 0, 0.3);
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      p += (target - p) * Math.min(1, dt * 3);
      const pulse = modelsReducedMotion() ? 1 : 0.85 + 0.15 * Math.sin(t * (2 + p * 4));
      const f = fade * (1 - flick * 0.7);
      runeMat.color
        .copy(DIM)
        .lerp(HOT, p * 0.6)
        .multiplyScalar((0.45 + 2.4 * p) * pulse * f);
      glowMat.opacity = (0.15 + 0.5 * p) * pulse * f;
      if (!modelsReducedMotion()) runes.rotation.y = t * 0.05 * (0.3 + p);
      glow.scale.setScalar(1 + p * 0.1);
      light.intensity = (0.2 + 1.6 * p) * pulse * f;
      if (fade > 0.05) {
        for (let n = cinders.tick(dt, (2 + p * 16) * budget(quality) * fade); n > 0; n--) {
          const a = rand(0, Math.PI * 2);
          const rr = rand(0.25, 0.44);
          fxEmber(add, Math.cos(a) * rr, 0.02, Math.sin(a) * rr, 0.35 + p * 0.5, 0.6 + p * 0.6);
        }
      }
    },
    dispose() {
      disposeBase(b);
    },
  };
}
