// The set-piece textures more than one group of set pieces draws: a soft ring (the ritual
// circle's glow, elite auras) and jagged glowing cracks (vents, the ritual circle's break).
// Cached by key in kitCache, like the kit's own canvas textures. And the additive card their light
// columns, bands and streaks are drawn on.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { OUTPUT_GLSL } from '../glsl';
import { ownTex } from './kitCache';

// ================================================================ shared textures and shaders

/** A soft ring (auras, the ritual glow). */
export function ringTex(): THREE.Texture {
  return ownTex('sp:ring', 128, (c, s) => {
    const img = c.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const d = Math.hypot(x - s / 2 + 0.5, y - s / 2 + 0.5) / (s / 2);
        const ring = Math.exp(-(((d - 0.8) / 0.09) ** 2));
        const fill = Math.max(0, 1 - d) * 0.35;
        const a = Math.min(1, ring + fill * (d < 0.8 ? 1 : 0));
        const i = (y * s + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Jagged cracks radiating from the centre (white on transparent). */
export function crackTex(seed: number): THREE.Texture {
  return ownTex(`sp:crack:${seed}`, 256, (c, s) => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const branch = (r: () => number, x: number, y: number, a: number, len: number, w: number, depth: number) => {
      let px = x;
      let py = y;
      c.beginPath();
      c.moveTo(px, py);
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i < 6; i++) {
        a += (r() - 0.5) * 0.9;
        px += Math.cos(a) * (len / 6);
        py += Math.sin(a) * (len / 6);
        c.lineTo(px, py);
        pts.push([px, py, a]);
      }
      c.lineWidth = w;
      c.stroke();
      if (depth > 0) for (const [bx, by, ba] of pts) if (r() < 0.3) branch(r, bx, by, ba + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.45, w * 0.6, depth - 1);
    };
    // the same cracks twice (same seed): a wide soft glow, then a hot thin core
    const draw = (style: string, wk: number, blur: number) => {
      const r = rng(seed);
      c.strokeStyle = style;
      c.shadowColor = style;
      c.shadowBlur = blur;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + r() * 0.6;
        branch(r, s / 2 + Math.cos(a) * 6, s / 2 + Math.sin(a) * 6, a, s * (0.26 + r() * 0.16), 4.5 * wk, 2);
      }
    };
    draw('rgba(255,255,255,0.35)', 2.2, 10);
    draw('rgba(255,255,255,1)', 0.8, 2);
    c.shadowBlur = 0;
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.14);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
}

/**
 * An additive, two-sided shader card (own material). `declare` names its uniforms, `body` works out
 * `a`, the glow's strength at `vUv`; it shines in `uColor`.
 */
export function glowCard(uniforms: Record<string, THREE.IUniform>, declare: string, body: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${declare} varying vec2 vUv;
void main(){
${body}
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
${OUTPUT_GLSL}
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
