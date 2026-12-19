// The set pieces the furnishings (scene/furnish.ts) build: the wayside shrine and the
// portcullis. Conventions as in setpieces.ts; what they share with the other pieces is in
// pieceKit.ts.

import * as THREE from 'three';
import type { LightAnchor, Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { excludeFromOverride, flameFlicker, type FlameSpec } from './flame';
import { addCandle, archPath, box, cached, chipBlock, cyl, extrude, instance, lathe, rbox, sphere, T, torus } from './kit';
import { mat } from './kitMaterials';
import { rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo } from './kitCache';
import { base, budget, count, disposeBase, emit, flamesOf, fxDust, fxSmoke, glowSprite, poolOf, type SetPiece, tickBase } from './pieceKit';
import { OUTPUT_GLSL } from '../glsl';

/** Additive vertical gradient card (light columns, wind streaks). */
function beamMaterial(color: THREE.ColorRepresentation, streaks: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(color) }, uStreaks: { value: streaks } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uAlpha; uniform vec3 uColor; uniform float uStreaks; varying vec2 vUv;
void main(){
  float y = vUv.y;
  float s = 0.5 + 0.5 * sin(vUv.x * 6.2832 * uStreaks + sin(y * 5.0 - uTime * 2.2) * 1.8);
  float a = uAlpha * pow(1.0 - y, 1.4) * smoothstep(0.0, 0.12, y) * mix(0.35, 1.0, s);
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

// ================================================================ wayside shrine

export interface ShrineProp extends SetPiece {
  light: LightAnchor;
  /** ~2 s: candles flare, the carved mark and a pale-gold column of light rise, then the candles gutter out (used). Ignored once used. */
  pray(): Promise<void>;
  /** Used: candles out, bowl dark, mark dim (for loading a saved state). */
  setUsed(used: boolean): void;
  readonly used: boolean;
}

export function createShrine(quality: Quality = 'medium'): ShrineProp {
  const TOP = 0.66;
  const c = cached('sp:shrine', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.6, 0.08, 0.6, 3, 0.02), 0, 0.04, 0));
    k.add('stoneWarm', T(chipBlock(k, 0.42, 0.5, 0.42, 7, 0.025), 0, 0.33, 0));
    k.add('stoneDark', T(chipBlock(k, 0.52, 0.08, 0.52, 11, 0.02), 0, 0.62, 0));
    // the votive bowl on a short foot
    const bowl: Array<[number, number]> = [
      [0, 0],
      [0.07, 0],
      [0.075, 0.015],
      [0.04, 0.03],
      [0.05, 0.045],
      [0.12, 0.075],
      [0.15, 0.11],
      [0.14, 0.115],
      [0.115, 0.085],
      [0, 0.075],
    ];
    k.add('bronze', lathe(bowl, k.seg(10, 16, 20)).translate(0, TOP, 0));
    // candle stubs at the corners, on wax puddles
    const specs: FlameSpec[] = [];
    const corners: Array<[number, number, number]> = [
      [-0.19, -0.18, 0.12],
      [0.19, -0.19, 0.09],
      [0.18, 0.19, 0.065],
      [-0.19, 0.18, 0.1],
    ];
    for (const [x, z, h] of corners) {
      k.add('wax', T(cyl(0.036, 0.042, 0.008, 10), x, TOP + 0.004, z, 0, 0, 0, 1, 1, 1.2));
      specs.push(addCandle(k, x, TOP, z, h, 0.021));
    }
    if (k.q !== 'low') {
      specs.push(addCandle(k, -0.1, TOP, -0.2, 0.05, 0.014));
      // offerings: a few coins and a string of beads
      const r = rng(31);
      for (let i = 0; i < 4; i++) k.add('coins', T(cyl(0.016, 0.016, 0.004, 8), 0.1 + r() * 0.08, TOP + 0.003, 0.08 + r() * 0.1, r() * 0.3, 0, r() * 0.3));
      for (let i = 0; i < 9; i++) {
        const a = -0.4 + i * 0.22;
        k.add('paint|#5a1a14|0.4', T(sphere(0.009, 6, 4), -0.17 + Math.cos(a) * 0.05, TOP + 0.008, 0.05 + Math.sin(a) * 0.07));
      }
    }
    return specs;
  });
  // the carved mark (the "waymark": a ring sun over a rising stem and two chevrons), own lit material
  const sym = cached('sp:shrine_sym', quality, (k) => {
    const z = 0.212;
    const ws = k.seg(12, 20, 28);
    k.add('glow|#ffffff|1', T(torus(0.055, 0.0075, 4, ws), 0, 0.44, z));
    k.add('glow|#ffffff|1', T(sphere(0.012, 6, 4), 0, 0.44, z, 0, 0, 0, 1, 1, 0.4));
    k.add('glow|#ffffff|1', T(box(0.014, 0.2, 0.006), 0, 0.285, z));
    for (const [y, w] of [
      [0.25, 0.07],
      [0.19, 0.095],
    ]) {
      for (const sx of [-1, 1]) k.add('glow|#ffffff|1', T(box(w, 0.012, 0.006), (sx * w) / 2.3, y - 0.012, z, 0, 0, sx * 0.55));
    }
    for (const a of [-0.55, 0, 0.55]) {
      k.add('glow|#ffffff|1', T(box(0.01, 0.04, 0.006), Math.sin(a) * 0.09, 0.44 + Math.cos(a) * 0.09, z, 0, 0, -a));
    }
  });
  const b = base('shrine');
  instance(c.parts, b.root);
  const symMat = new THREE.MeshStandardMaterial({ color: '#5e5040', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.3, roughness: 0.7 });
  b.owned.push(symMat);
  for (const p of sym.parts) {
    const m = new THREE.Mesh(p.geo, symMat);
    m.matrixAutoUpdate = false;
    b.root.add(m);
  }
  const oilMat = new THREE.MeshStandardMaterial({ color: '#140d06', emissive: new THREE.Color('#ff7a1a'), emissiveIntensity: 0.7, roughness: 0.15 });
  b.owned.push(oilMat);
  const oil = new THREE.Mesh(
    cachedGeo('sp:oil', () => new THREE.CircleGeometry(0.126, 20).rotateX(-Math.PI / 2)),
    oilMat,
  );
  oil.position.y = TOP + 0.098;
  b.root.add(oil);
  const specs = c.data;
  const flames = flamesOf(b, specs, b.root);
  const flare = flamesOf(
    b,
    specs.map((s) => ({ ...s, w: s.w * 1.4, h: s.h * 1.9 })),
    b.root,
  );
  flare.object.visible = false;
  const halos = specs.map((s) => {
    const h = glowSprite('#ffd27a', 0.3, 0);
    h.position.set(s.x, s.y + 0.05, s.z);
    b.root.add(h);
    return h;
  });
  const colMat = beamMaterial(new THREE.Color('#ffe0a0').multiplyScalar(0.8), 5);
  b.owned.push(colMat);
  const column = new THREE.Mesh(
    cachedGeo('sp:shrine_col', () => new THREE.CylinderGeometry(0.2, 0.3, 1.5, 16, 1, true).translate(0, 0.75, 0)),
    colMat,
  );
  column.position.y = TOP + 0.08;
  column.renderOrder = 10;
  column.visible = false;
  excludeFromOverride(column);
  b.root.add(column);
  const add = poolOf(b, 160, 'add');
  const norm = poolOf(b, 40, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, TOP + 0.25, 0), color: 0xffb070, intensity: 1.1, flicker: 0.5 };
  let used = false;
  let boost = 0;
  const gold = new THREE.Color(0xffe2a0);
  const warm = new THREE.Color(0xffb070);
  const tmp = new THREE.Color();
  const setUsed = (u: boolean) => {
    used = u;
    flames.object.visible = !u;
    flare.object.visible = false;
    halos.forEach((h) => (h.material.opacity = 0));
    column.visible = false;
    boost = 0;
  };
  return {
    root: b.root,
    light,
    get used() {
      return used;
    },
    setUsed,
    pray() {
      if (used || b.tasks.busy) return Promise.resolve();
      let snuffed = false;
      const D = 2.2;
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        const fl = t < 0.2 ? t / 0.2 : t < 1.25 ? 1 : 1 - span(t, 1.25, 1.45);
        const col = span(t, 0.2, 0.6) * (1 - span(t, 1.4, 2.1));
        boost = Math.max(fl, col);
        flare.object.visible = !snuffed && fl > 0.3;
        flames.object.visible = !snuffed && !flare.object.visible;
        halos.forEach((h) => (h.material.opacity = fl * 0.4));
        column.visible = col > 0.01;
        colMat.uniforms.uAlpha.value = col * 0.38;
        if (t > 0.25 && t < 1.4) {
          for (let i = count(dt * 40 * budget(quality)); i > 0; i--) {
            const a = rand(0, Math.PI * 2);
            const r = rand(0.05, 0.25);
            emit(add, {
              x: Math.cos(a) * r,
              y: TOP + 0.1,
              z: Math.sin(a) * r,
              vy: rand(0.5, 1.1),
              vx: -Math.cos(a) * 0.05,
              vz: -Math.sin(a) * 0.05,
              life: rand(1, 1.6),
              size0: 0.05,
              size1: 0.02,
              r0: 2.6,
              g0: 2.1,
              b0: 1.2,
              r1: 1.2,
              g1: 0.9,
              b1: 0.5,
              fadeIn: 0.2,
              fadeOut: 0.5,
              flicker: 0.3,
            });
          }
        }
        if (!snuffed && t >= 1.35) {
          snuffed = true;
          used = true;
          flames.object.visible = flare.object.visible = false;
          for (const s of specs) for (let i = 0; i < 3; i++) fxSmoke(norm, s.x, s.y + 0.02 + i * 0.03, s.z, 0.25, 0.16, 0.35);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      const f = flameFlicker(t, 3.3);
      tmp.copy(warm).lerp(gold, boost);
      light.color = tmp.getHex();
      light.intensity = used && boost < 0.01 ? 0 : (used ? 0 : 1.1 * f) + boost * 1.0;
      oilMat.emissiveIntensity = used ? 0.01 + boost * 0.6 : 0.16 * f + boost * 0.6;
      symMat.emissiveIntensity = (used ? 0.05 : 0.3) + boost * 1.6;
      colMat.uniforms.uTime.value = t;
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ portcullis

export interface PortcullisProp extends SetPiece {
  /** ~1.3 s: the grille ratchets up into the arch. Resolves when up. */
  raise(): Promise<void>;
  /** ~0.5 s: it drops and slams, dust from the threshold. Resolves after the slam. */
  lower(): Promise<void>;
  /** Snap open/closed without animation. */
  setOpen(open: boolean): void;
  readonly open: boolean;
}

/** Same opening as createDoor (0.9 wide, arched to 0.92) with its own stone frame; place it like a door (on the edge, rotated for N/S edges). */
export function createPortcullis(quality: Quality = 'medium'): PortcullisProp {
  const D = 0.22;
  const frame = cached('sp:portcullis_frame', quality, (k) => {
    const heights = [0.27, 0.25, 0.26];
    for (const sx of [-1, 1]) {
      let y = 0;
      heights.forEach((h, i) => {
        const wide = (i + (sx > 0 ? 0 : 1)) % 2 === 0;
        const w = wide ? 0.2 : 0.16;
        k.add('stoneDark', T(chipBlock(k, w, h - 0.008, D, i * 5 + sx * 3, 0.018), sx * (0.45 + w / 2), y + h / 2, 0));
        y += h;
      });
      // the groove the grille runs in
      k.add('void', T(box(0.004, 0.8, 0.05), sx * 0.449, 0.4, 0));
    }
    const head = new THREE.Shape();
    head.moveTo(-0.62, 0.78);
    head.lineTo(-0.45, 0.78);
    archPath(head, 0.45, 0.78, 0.14, false);
    head.lineTo(0.62, 0.78);
    head.lineTo(0.62, WALL_HEIGHT);
    head.lineTo(-0.62, WALL_HEIGHT);
    head.closePath();
    k.add('stoneDark', extrude(head, D, 0.015, k.seg(8, 16, 24), k.seg(1, 2, 3)));
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const a = Math.PI / 2 - i * 0.22;
      for (const sz of [-1, 1]) k.add('soot', T(box(0.006, 0.17, 0.004), Math.cos(a) * 0.88, 0.127 + Math.sin(a) * 0.88, sz * (D / 2 + 0.001), 0, 0, a - Math.PI / 2));
    }
    k.add('stoneWarm', T(chipBlock(k, 0.15, 0.22, D + 0.05, 98, 0.012), 0, 1.0, 0));
    k.add('stoneDark', T(rbox(k, 1.0, 0.03, D + 0.02, 0.01), 0, 0.012, 0));
    // iron keystone band and slot lip under the arch
    for (const sz of [-1, 1]) k.add('blackiron', T(rbox(k, 0.12, 0.03, 0.012, 0.004), 0, 0.95, sz * ((D + 0.05) / 2 + 0.004)));
  });
  const grille = cached('sp:portcullis_grille', quality, (k) => {
    const n = 7;
    const s = k.seg(5, 6, 8);
    for (let i = 0; i < n; i++) {
      const x = -0.39 + (i * 0.78) / (n - 1);
      k.add('blackiron', T(cyl(0.017, 0.017, 0.94, s), x, 0.07 + 0.47, 0));
      k.add('blackiron', T(cyl(0.0, 0.02, 0.075, s), x, 0.0375, 0, Math.PI, 0, 0));
    }
    for (const y of [0.24, 0.52, 0.8]) {
      for (const z of [-1, 1]) k.add('blackiron', T(rbox(k, 0.86, 0.045, 0.012, 0.004), 0, y, z * 0.021));
      if (k.q !== 'low') for (let i = 0; i < n; i++) for (const z of [-1, 1]) k.add('iron', T(sphere(0.009, 6, 4), -0.39 + (i * 0.78) / (n - 1), y, z * 0.029, 0, 0, 0, 1, 1, 0.5));
    }
  });
  const b = base('portcullis');
  instance(frame.parts, b.root);
  const u = { uLift: { value: 0 }, uClip: { value: WALL_HEIGHT - 0.02 } };
  const patch = <M extends THREE.Material>(m: M): M => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLift = u.uLift;
      sh.uniforms.uClip = u.uClip;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying float vClipY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += uLift;\nvClipY = transformed.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uClip;\nvarying float vClipY;')
        .replace('#include <clipping_planes_fragment>', 'if (vClipY > uClip) discard;\n#include <clipping_planes_fragment>');
    };
    m.customProgramCacheKey = () => 'sp-portcullis-clip';
    b.owned.push(m);
    return m;
  };
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const dist = patch(new THREE.MeshDistanceMaterial());
  for (const p of grille.parts) {
    const m = new THREE.Mesh(p.geo, patch(mat(p.mat).clone()));
    m.castShadow = true;
    m.receiveShadow = true;
    m.customDepthMaterial = depth;
    m.customDistanceMaterial = dist;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    b.root.add(m);
  }
  const norm = poolOf(b, 60, 'normal');
  const UP = 0.84;
  let open = false;
  const setOpen = (v: boolean) => {
    b.tasks.cancel();
    open = v;
    u.uLift.value = v ? UP : 0;
  };
  return {
    root: b.root,
    get open() {
      return open;
    },
    setOpen,
    raise() {
      if (open && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      open = true;
      const from = u.uLift.value;
      for (let i = 0; i < 5 * budget(quality); i++) fxDust(norm, rand(-0.35, 0.35), 0.85, rand(-0.08, 0.08), 0, 0, 0.5);
      return b.tasks.play(1.3 * (1 - from / UP) + 0.05, (k) => {
        // ratchet: eased rise with a tooth every few cm
        const e = smooth01(k);
        const tooth = modelsReducedMotion() ? 0 : Math.max(0, Math.sin(k * 40)) * 0.008 * (1 - k);
        u.uLift.value = from + (UP - from) * e - tooth;
      });
    },
    lower() {
      if (!open && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      open = false;
      const from = u.uLift.value;
      let slam = false;
      const tFall = Math.sqrt((2 * from) / 12) || 0.01;
      return b.tasks.play(tFall + 0.35, (_k, _dt, t) => {
        if (t < tFall) {
          u.uLift.value = Math.max(0, from - 6 * t * t);
          return;
        }
        if (!slam) {
          slam = true;
          const q = budget(quality);
          for (let i = 0; i < 16 * q + 3; i++) fxDust(norm, rand(-0.42, 0.42), 0.03, rand(-0.06, 0.06), rand(-0.2, 0.2), rand(-1, 1) * 0.6, 0.7);
        }
        const tb = t - tFall;
        u.uLift.value = modelsReducedMotion() ? 0 : Math.abs(Math.sin(tb * 30)) * 0.02 * Math.max(0, 1 - tb / 0.3);
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}
