// A small 3D dice tray for the HUD. It owns its own WebGL renderer and draws on
// the canvas it is given. Dice drop in, tumble with a keyframed roll (the cube
// rises on its edges and flops onto its faces), bounce, and come to rest with
// exactly the requested face up. Everything is procedural: carved glyph
// textures are drawn on canvases at start-up. The loop only runs while dice
// move or a highlight fades in, so an idle tray costs nothing.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Face } from '../engine/types';
import { normalFromHeight } from './materials';
import { clamp01, rng } from '../lib/math';
import { makeCanvas } from './canvas';

export type DieSpec = { kind: 'rune'; face: Face; side: 'hero' | 'foe' } | { kind: 'd6'; value: number };

export interface RollOptions {
  /** Shorter animation (~0.45 s). */
  fast?: boolean;
  /** No animation at all: dice appear at rest. */
  reducedMotion?: boolean;
  /** Colour-blind aid: each glyph gets a distinct border shape. */
  shapes?: boolean;
}

/** A die's glow: the counted faces glow as hits or blocks; 'none' is a fresh die's. */
type HighlightTone = 'hit' | 'block' | 'none';

const MAX_DICE = 8;
const SIZE = 1;
const BEVEL = 0.14;
const HALF = SIZE / 2;
const SPACING = 1.5;
const TEX = 256;

// BoxGeometry group order: +X, -X, +Y, -Y, +Z, -Z
const NORMALS = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];
/** Rune die: blade on three faces, one each of sun, moon and star. */
const RUNE_LAYOUT: Face[] = ['blade', 'moon', 'sun', 'blade', 'star', 'blade'];
/** d6 with opposite faces summing to 7. */
const D6_LAYOUT = [1, 6, 2, 5, 3, 4];

const TONE_COLOR: Record<Exclude<HighlightTone, 'none'>, THREE.Color> = {
  hit: new THREE.Color('#ff7a2a'),
  block: new THREE.Color('#7fb8ff'),
};

const INK_HERO: Record<Face, string> = { blade: '#7a1016', sun: '#b8860b', moon: '#4f6f96', star: '#6a3aa8' };
const INK_FOE: Record<Face, string> = { blade: '#f0b8b0', sun: '#f2d891', moon: '#c4dcf5', star: '#dcc6f5' };

// ---------------------------------------------------------------- canvas helpers

/** Fills a shape given by its corners (0..1 across the face). */
function fillShape(g: CanvasRenderingContext2D, pts: ReadonlyArray<readonly [number, number]>) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x * TEX, y * TEX) : g.moveTo(x * TEX, y * TEX)));
  g.closePath();
  g.fill();
}

/** Each face's glyph, drawn in the canvas's fill and stroke (`s`: the face's side in pixels). */
const GLYPHS: Record<Face, (g: CanvasRenderingContext2D, s: number) => void> = {
  blade(g, s) {
    // a straight sword, point up, with a fuller cut down the blade
    fillShape(g, [
      [0.5, 0.12],
      [0.556, 0.23],
      [0.548, 0.61],
      [0.452, 0.61],
      [0.444, 0.23],
    ]);
    // swept crossguard
    fillShape(g, [
      [0.3, 0.6],
      [0.36, 0.615],
      [0.64, 0.615],
      [0.7, 0.6],
      [0.68, 0.665],
      [0.32, 0.665],
    ]);
    g.fillRect(0.468 * s, 0.66 * s, 0.064 * s, 0.15 * s);
    g.beginPath();
    g.arc(0.5 * s, 0.845 * s, 0.045 * s, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 0.016 * s;
    g.beginPath();
    g.moveTo(0.5 * s, 0.25 * s);
    g.lineTo(0.5 * s, 0.56 * s);
    g.stroke();
    g.fillRect(0.488 * s, 0.7 * s, 0.024 * s, 0.006 * s);
    g.fillRect(0.488 * s, 0.75 * s, 0.024 * s, 0.006 * s);
    g.globalCompositeOperation = 'source-over';
  },
  sun(g, s) {
    g.beginPath();
    g.arc(0.5 * s, 0.5 * s, 0.15 * s, 0, Math.PI * 2);
    g.fill();
    const rays = 12;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 - Math.PI / 2;
      const r0 = 0.19;
      const r1 = i % 2 ? 0.3 : 0.36;
      const w = i % 2 ? 0.09 : 0.11;
      fillShape(g, [
        [0.5 + Math.cos(a - w) * r0, 0.5 + Math.sin(a - w) * r0],
        [0.5 + Math.cos(a) * r1, 0.5 + Math.sin(a) * r1],
        [0.5 + Math.cos(a + w) * r0, 0.5 + Math.sin(a + w) * r0],
      ]);
    }
    // a carved pupil ring in the disc
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 0.018 * s;
    g.beginPath();
    g.arc(0.5 * s, 0.5 * s, 0.09 * s, 0, Math.PI * 2);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  },
  moon(g, s) {
    g.beginPath();
    g.arc(0.5 * s, 0.5 * s, 0.27 * s, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(0.6 * s, 0.43 * s, 0.225 * s, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    // two small companion stars
    for (const [x, y, r] of [
      [0.7, 0.66, 0.022],
      [0.78, 0.55, 0.014],
    ]) {
      g.beginPath();
      g.arc(x * s, y * s, r * s, 0, Math.PI * 2);
      g.fill();
    }
  },
  star(g) {
    // four-pointed star with a small inner diamond cut out
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 0.085 : 0.35;
      pts.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]);
    }
    fillShape(g, pts);
    g.globalCompositeOperation = 'destination-out';
    fillShape(g, [
      [0.5, 0.455],
      [0.545, 0.5],
      [0.5, 0.545],
      [0.455, 0.5],
    ]);
    g.globalCompositeOperation = 'source-over';
  },
};

/** The colour-blind aid: a border of a shape of its own round each glyph (none round the blade). */
function borderShape(g: CanvasRenderingContext2D, face: Face, s: number) {
  g.lineWidth = 0.035 * s;
  g.beginPath();
  if (face === 'sun') g.arc(0.5 * s, 0.5 * s, 0.43 * s, 0, Math.PI * 2);
  else if (face === 'moon') g.rect(0.1 * s, 0.1 * s, 0.8 * s, 0.8 * s);
  else if (face === 'star') {
    g.moveTo(0.5 * s, 0.05 * s);
    g.lineTo(0.95 * s, 0.5 * s);
    g.lineTo(0.5 * s, 0.95 * s);
    g.lineTo(0.05 * s, 0.5 * s);
    g.closePath();
  }
  g.stroke();
}

/** White glyph on a transparent canvas. */
function glyphMask(face: Face, shapes: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(TEX);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  GLYPHS[face](g, TEX);
  if (shapes) borderShape(g, face, TEX);
  return c;
}

function pipMask(value: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(TEX);
  const s = TEX;
  const L = 0.27;
  const M = 0.5;
  const H = 0.73;
  const spots: Record<number, Array<[number, number]>> = {
    1: [[M, M]],
    2: [
      [L, L],
      [H, H],
    ],
    3: [
      [L, L],
      [M, M],
      [H, H],
    ],
    4: [
      [L, L],
      [H, L],
      [L, H],
      [H, H],
    ],
    5: [
      [L, L],
      [H, L],
      [M, M],
      [L, H],
      [H, H],
    ],
    6: [
      [L, L],
      [H, L],
      [L, M],
      [H, M],
      [L, H],
      [H, H],
    ],
  };
  g.fillStyle = '#fff';
  for (const [x, y] of spots[value] ?? spots[1]) {
    g.beginPath();
    g.arc(x * s, y * s, (value === 1 ? 0.11 : 0.085) * s, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/** Colour of a mask, as a new canvas. */
function tint(mask: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const [c, g] = makeCanvas(mask.width);
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  return c;
}

interface FaceStyle {
  base: [string, string];
  speck: number;
  dark: boolean;
}

const STYLES: Record<'hero' | 'foe' | 'd6', FaceStyle> = {
  hero: { base: ['#f3ead2', '#d6c7a2'], speck: 0.1, dark: false },
  foe: { base: ['#46423e', '#2b2927'], speck: 0.18, dark: true },
  d6: { base: ['#b3201f', '#7d1214'], speck: 0.06, dark: true },
};

/** Draw one carved face: base, inked engraving, height field, emissive mask. */
function paintFace(style: FaceStyle, mask: HTMLCanvasElement, ink: string, seed: number) {
  const s = TEX;
  const r = rng(seed);
  const [col, c] = makeCanvas(TEX);
  const grad = c.createRadialGradient(s * 0.42, s * 0.4, s * 0.05, s / 2, s / 2, s * 0.75);
  grad.addColorStop(0, style.base[0]);
  grad.addColorStop(1, style.base[1]);
  c.fillStyle = grad;
  c.fillRect(0, 0, s, s);
  // bone grain / stone speckle
  for (let i = 0; i < 900; i++) {
    const a = style.speck * r();
    c.fillStyle = r() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`;
    const w = style.dark ? 1 + r() * 2 : 2 + r() * 10;
    c.fillRect(r() * s, r() * s, w, style.dark ? w : 1);
  }
  // carved: a dark lip offset down-right, then the ink, then a thin worn edge
  const shadow = tint(mask, style.dark ? 'rgba(0,0,0,0.75)' : 'rgba(60,40,20,0.55)');
  c.drawImage(shadow, 3, 3);
  const edge = tint(mask, style.dark ? 'rgba(255,255,255,0.25)' : 'rgba(255,250,235,0.7)');
  c.drawImage(edge, -2, -2);
  c.drawImage(tint(mask, ink), 0, 0);

  const [hgt, h] = makeCanvas(TEX);
  h.fillStyle = '#c8c8c8';
  h.fillRect(0, 0, s, s);
  for (let i = 0; i < 500; i++) {
    const v = 150 + Math.floor(r() * 80);
    h.fillStyle = `rgb(${v},${v},${v})`;
    h.fillRect(r() * s, r() * s, 2, 2);
  }
  h.globalAlpha = 0.85;
  h.drawImage(tint(mask, '#202020'), 0, 0);
  h.globalAlpha = 1;

  const [emi, e] = makeCanvas(TEX);
  e.fillStyle = '#000';
  e.fillRect(0, 0, s, s);
  e.drawImage(mask, 0, 0);
  return { col, hgt: normalFromHeight(hgt, 2.4), emi };
}

// ---------------------------------------------------------------- die state

interface Die {
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  topMat: THREE.MeshPhysicalMaterial;
  topIndex: number;
  final: THREE.Vector3;
  qFinal: THREE.Quaternion;
  dir: THREE.Vector3;
  axis: THREE.Vector3;
  travel: number;
  drop: number;
  turns: number;
  yaw: number;
  delay: number;
  dur: number;
  tone: HighlightTone;
  glowStart: number;
  kind: 'hero' | 'foe' | 'd6';
  bounces: number;
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(0xffffff);
const MISS_DIM = new THREE.Color(0x6b6660);
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();

/** The side of the cube that shows what was thrown (one of three for a blade). */
function pickSide(spec: DieSpec): number {
  if (spec.kind === 'rune') {
    const options = RUNE_LAYOUT.map((f, k) => (f === spec.face ? k : -1)).filter((k) => k >= 0);
    return options[Math.floor(Math.random() * options.length)];
  }
  return Math.max(0, D6_LAYOUT.indexOf(Math.min(6, Math.max(1, Math.round(spec.value)))));
}

function support(angle: number) {
  // half height of a rounded cube rotated about an edge-aligned horizontal axis
  return (HALF - BEVEL) * (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) + BEVEL;
}

/** Flop remap: slow while climbing onto an edge, quick when falling past it. */
function flop(angle: number) {
  const q = angle / (Math.PI / 2);
  const k = Math.floor(q);
  const f = q - k;
  return (k + f - (0.75 * Math.sin(2 * Math.PI * f)) / (2 * Math.PI)) * (Math.PI / 2);
}

/** Height of the die above its rest height (drop + two bounces). */
function airborne(u: number, drop: number) {
  const u1 = 0.36;
  const u2 = 0.6;
  const u3 = 0.75;
  if (u < u1) return drop * (1 - (u / u1) ** 2);
  if (u < u2) {
    const s = (u - u1) / (u2 - u1);
    return 4 * drop * 0.17 * s * (1 - s);
  }
  if (u < u3) {
    const s = (u - u2) / (u3 - u2);
    return 4 * drop * 0.05 * s * (1 - s);
  }
  return 0;
}

// ---------------------------------------------------------------- the tray

export interface DiceViewport {
  x: number;
  y: number;
  w: number;
  h: number;
  fullW: number;
  fullH: number;
}

export interface SharedDiceTarget {
  renderer: THREE.WebGLRenderer;
  env: THREE.Texture;
  getViewport: () => DiceViewport | null;
}

export class DiceTray {
  private renderer: THREE.WebGLRenderer;
  private ownsRenderer: boolean;
  private canvas: HTMLCanvasElement | null = null;
  private getViewport: (() => DiceViewport | null) | null = null;
  private lastVpW = 0;
  private lastVpH = 0;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 2, 0.1, 100);
  private geometry: RoundedBoxGeometry;
  private planeGeo = new THREE.PlaneGeometry(1, 1);
  private shadowTex: THREE.CanvasTexture;
  private haloTex: THREE.CanvasTexture;
  private shadowMat: THREE.MeshBasicMaterial;
  private env: THREE.Texture;
  /** Per-face template materials, keyed by variant. */
  private templates = new Map<string, THREE.MeshPhysicalMaterial>();
  private textures: THREE.Texture[] = [];
  private faceUp: THREE.Vector3[];
  private dice: Die[] = [];
  private steady = false;
  private raf = 0;
  private rollStart = 0;
  private rollEnd = 0;
  private pending: (() => void) | null = null;
  private disposed = false;
  private count = 0;
  private fadeTimer = 0;
  private fadeStart = 0;
  private fadeDur = 0;
  private highlighted = false;
  private dimStart = 0;
  private onBounce?: (intensity: number, pan: number, kind: 'hero' | 'foe' | 'd6') => void;

  /** True when the tray owns its own WebGLRenderer (standalone preview), false when sharing World's context. */
  get hasOwnRenderer(): boolean {
    return this.ownsRenderer;
  }

  constructor(
    target: HTMLCanvasElement | SharedDiceTarget,
    opts?: { onBounce?: (intensity: number, pan: number, kind: 'hero' | 'foe' | 'd6') => void }
  ) {
    this.onBounce = opts?.onBounce;
    if ('renderer' in target) {
      this.ownsRenderer = false;
      this.renderer = target.renderer;
      this.env = target.env;
      this.getViewport = target.getViewport;
    } else {
      this.ownsRenderer = true;
      this.canvas = target;
      this.renderer = new THREE.WebGLRenderer({ canvas: target, alpha: true, antialias: true, powerPreference: 'low-power' });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.env = pmrem.fromScene(room, 0.04).texture;
      room.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      pmrem.dispose();
    }
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.32;

    const key = new THREE.DirectionalLight('#ffd6a0', 2.8);
    key.position.set(-3, 7, 4);
    const fill = new THREE.HemisphereLight('#a9b8ff', '#3a2414', 0.75);
    const rim = new THREE.DirectionalLight('#ffb37a', 0.8);
    rim.position.set(4, 3, -5);
    this.scene.add(key, fill, rim);

    this.geometry = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 4, BEVEL);
    this.faceUp = this.computeFaceUp();

    this.shadowTex = this.radial([
      [0, 'rgba(0,0,0,0.85)'],
      [0.45, 'rgba(0,0,0,0.45)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    this.haloTex = this.radial([
      [0, 'rgba(255,255,255,0)'],
      [0.38, 'rgba(255,255,255,0.15)'],
      [0.55, 'rgba(255,255,255,0.75)'],
      [0.7, 'rgba(255,255,255,0.3)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false });
    this.resize();
  }

  /** Re-reads the canvas CSS size (call from a ResizeObserver). */
  resize() {
    if (this.disposed) return;
    if (!this.ownsRenderer) {
      const vp = this.getViewport?.();
      if (vp && vp.w >= 2 && vp.h >= 2) {
        this.lastVpW = vp.w;
        this.lastVpH = vp.h;
        this.camera.aspect = vp.w / vp.h;
        this.frame(this.count);
      }
      return;
    }
    const w = Math.max(1, this.canvas!.clientWidth || this.canvas!.width || 260);
    const h = Math.max(1, this.canvas!.clientHeight || this.canvas!.height || 120);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.frame(this.count);
    if (!this.raf) this.render();
  }

  roll(dice: DieSpec[], opts: RollOptions = {}): Promise<void> {
    if (this.disposed) return Promise.resolve();
    this.cancelFade();
    this.settleNow();
    this.removeDice();
    this.highlighted = false;
    this.dimStart = 0;
    const list = dice.slice(0, MAX_DICE);
    this.count = list.length;
    this.frame(list.length);
    if (!list.length) {
      this.render();
      return Promise.resolve();
    }

    this.steady = !!opts.reducedMotion;
    const total = opts.reducedMotion ? 0 : opts.fast ? 0.45 : 0.9;
    list.forEach((spec, i) => {
      const die = this.throwDie(spec, i, list.length, total, opts.shapes ?? false);
      this.dice.push(die);
      this.pose(die, total ? 0 : 1);
    });

    if (!total) {
      this.render();
      return Promise.resolve();
    }
    this.rollStart = performance.now() / 1000;
    this.rollEnd = this.rollStart + total;
    return new Promise<void>((resolve) => {
      this.pending = resolve;
      this.kick();
    });
  }

  /** One die of `count` thrown in a roll of `total` seconds (0: it lies there at once): where it comes to rest, and how it gets there. */
  private throwDie(spec: DieSpec, i: number, count: number, total: number, shapes: boolean): Die {
    const rnd = Math.random;
    const rows = count <= 4 ? 1 : 2;
    const perRow = Math.ceil(count / rows);
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? count - row * perRow : perRow;
    const col = i - row * perRow;
    const final = new THREE.Vector3(
      (col - (inRow - 1) / 2) * SPACING + (rnd() - 0.5) * 0.22 + (row % 2 ? 0.2 : -0.1),
      HALF,
      rows === 1 ? (rnd() - 0.5) * 0.25 : (row === 0 ? -0.82 : 0.82) + (rnd() - 0.5) * 0.18
    );
    const topIndex = pickSide(spec);
    // chosen face up, small yaw jitter
    const yawJitter = (rnd() - 0.5) * 0.3;
    const qFinal = new THREE.Quaternion().setFromAxisAngle(_up, yawJitter).multiply(this.uprightTurn(topIndex));

    // thrown in from the left; the roll axis stays aligned with the die's
    // edges (so it rises on them believably), travel is perpendicular to it
    const axis = new THREE.Vector3(0, 0, -1).applyAxisAngle(_up, yawJitter);
    const dir = new THREE.Vector3(-axis.z, 0, axis.x);
    const travel = 2.2 + rnd() * 0.8;

    const { mats, topMat } = this.materialsFor(spec, shapes, topIndex);
    const mesh = new THREE.Mesh(this.geometry, mats);
    const shadow = new THREE.Mesh(this.planeGeo, this.shadowMat.clone());
    shadow.rotation.x = -Math.PI / 2;
    shadow.renderOrder = 1;
    const haloMat = new THREE.MeshBasicMaterial({
      map: this.haloTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      color: '#ffffff',
    });
    const halo = new THREE.Mesh(this.planeGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(final.x, 0.004, final.z);
    halo.scale.setScalar(2.1);
    halo.visible = false;
    halo.renderOrder = 2;
    this.scene.add(shadow, halo, mesh);

    const delay = total ? i * 0.03 * (total / 0.9) : 0;
    return {
      mesh,
      shadow,
      halo,
      haloMat,
      topMat,
      topIndex,
      final,
      qFinal,
      dir,
      axis,
      travel,
      drop: 2.6 + rnd() * 0.8,
      turns: (3 + Math.floor(rnd() * 3)) * (Math.PI / 2) + rnd() * 0.6,
      yaw: (rnd() - 0.5) * 2.2,
      delay,
      dur: Math.max(0.001, total - delay),
      tone: 'none',
      glowStart: 0,
      kind: spec.kind === 'rune' ? spec.side : 'd6',
      bounces: 0,
    };
  }

  /** The turn that brings a side up, its glyph upright for the viewer. */
  private uprightTurn(topIndex: number): THREE.Quaternion {
    const n = NORMALS[topIndex];
    const tu = this.faceUp[topIndex];
    _m1.makeBasis(n, tu, new THREE.Vector3().crossVectors(n, tu));
    const wN = _up;
    const wU = new THREE.Vector3(0, 0, -1);
    _m2.makeBasis(wN, wU, new THREE.Vector3().crossVectors(wN, wU));
    _m2.multiply(_m1.transpose());
    return new THREE.Quaternion().setFromRotationMatrix(_m2);
  }

  /**
   * Glow the given dice (the faces that counted). A tone applies to the listed
   * dice only, so hits and blocks can be shown side by side.
   */
  highlight(indices: number[], tone: Exclude<HighlightTone, 'none'>) {
    if (this.disposed) return;
    const now = performance.now() / 1000;
    this.highlighted = true;
    if (!this.dimStart) this.dimStart = now;
    for (const i of indices) {
      const d = this.dice[i];
      if (!d) continue;
      d.tone = tone;
      d.glowStart = now;
      d.topMat.emissive.copy(TONE_COLOR[tone]);
      d.haloMat.color.copy(TONE_COLOR[tone]);
      d.halo.visible = true;
    }
    this.kick();
  }

  clear() {
    this.cancelFade();
    this.settleNow();
    this.removeDice();
    this.highlighted = false;
    this.dimStart = 0;
    this.count = 0;
    if (!this.disposed) this.render();
  }

  /**
   * Fade the dice out, then empty the tray: the end of a turn. A roll that starts meanwhile
   * cancels the fade and shows normally. `ms` 0 empties it at once (reduced motion).
   */
  fadeOut(ms = 450) {
    if (this.disposed || !this.dice.length || this.fadeTimer || this.fadeStart) return;
    if (ms <= 0) {
      this.clear();
      return;
    }
    if (!this.ownsRenderer) {
      this.fadeStart = performance.now() / 1000;
      this.fadeDur = ms / 1000;
      return;
    }
    this.canvas!.style.transition = `opacity ${ms}ms ease-out`;
    this.canvas!.style.opacity = '0';
    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = 0;
      this.clear();
    }, ms);
  }

  private cancelFade() {
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    this.fadeTimer = 0;
    this.fadeStart = 0;
    this.fadeDur = 0;
    if (this.canvas) {
      this.canvas.style.transition = '';
      this.canvas.style.opacity = '';
    }
  }

  dispose() {
    if (this.disposed) return;
    this.clear();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.geometry.dispose();
    this.planeGeo.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.haloTex.dispose();
    this.templates.forEach((m) => m.dispose());
    this.templates.clear();
    this.textures.forEach((t) => t.dispose());
    this.textures.length = 0;
    if (this.ownsRenderer) {
      this.env.dispose();
      const gl = this.renderer.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      this.renderer.dispose();
      // a canvas that stays on the page is reused (hot reload): keep its context alive
      if (this.canvas && !this.canvas.isConnected) this.renderer.forceContextLoss();
    }
  }

  // ------------------------------------------------------------ internals

  private radial(stops: Array<[number, string]>) {
    const [c, g] = makeCanvas(128);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [o, col] of stops) grad.addColorStop(o, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /** Direction in local die space of the "up" of each face's texture (v axis). */
  private computeFaceUp(): THREE.Vector3[] {
    const pos = this.geometry.getAttribute('position');
    const uv = this.geometry.getAttribute('uv');
    const nor = this.geometry.getAttribute('normal');
    return this.geometry.groups.slice(0, 6).map((grp, k) => {
      const n = NORMALS[k];
      const axes = [0, 1, 2].filter((a) => Math.abs(n.getComponent(a)) < 0.5);
      const cov = [0, 0];
      const mean = [0, 0, 0];
      let count = 0;
      const pts: Array<[number, number, number]> = [];
      for (let i = grp.start; i < grp.start + grp.count; i++) {
        if (nor.getX(i) * n.x + nor.getY(i) * n.y + nor.getZ(i) * n.z < 0.999) continue;
        const p: [number, number, number] = [pos.getComponent(i, axes[0]), pos.getComponent(i, axes[1]), uv.getY(i)];
        pts.push(p);
        mean[0] += p[0];
        mean[1] += p[1];
        mean[2] += p[2];
        count++;
      }
      for (let j = 0; j < 3; j++) mean[j] /= Math.max(1, count);
      for (const p of pts) {
        cov[0] += (p[0] - mean[0]) * (p[2] - mean[2]);
        cov[1] += (p[1] - mean[1]) * (p[2] - mean[2]);
      }
      const pick = Math.abs(cov[0]) >= Math.abs(cov[1]) ? 0 : 1;
      const v = new THREE.Vector3();
      v.setComponent(axes[pick], Math.sign(cov[pick]) || 1);
      return v;
    });
  }

  private template(key: string, make: () => { col: HTMLCanvasElement; hgt: HTMLCanvasElement; emi: HTMLCanvasElement }, kind: 'hero' | 'foe' | 'd6') {
    const hit = this.templates.get(key);
    if (hit) return hit;
    const { col, hgt, emi } = make();
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      this.textures.push(t);
      return t;
    };
    const params: Record<typeof kind, THREE.MeshPhysicalMaterialParameters> = {
      hero: { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: new THREE.Color('#fff1d0') },
      foe: { roughness: 0.78, clearcoat: 0.1, clearcoatRoughness: 0.7 },
      d6: { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 },
    };
    const m = new THREE.MeshPhysicalMaterial({
      map: tex(col, true),
      normalMap: tex(hgt, false),
      normalScale: new THREE.Vector2(0.9, 0.9),
      emissiveMap: tex(emi, true),
      emissive: new THREE.Color(0, 0, 0),
      emissiveIntensity: 0,
      metalness: 0,
      ...params[kind],
    });
    this.templates.set(key, m);
    return m;
  }

  private materialsFor(spec: DieSpec, shapes: boolean, topIndex: number) {
    const mats: THREE.MeshPhysicalMaterial[] = [];
    for (let k = 0; k < 6; k++) {
      if (spec.kind === 'rune') {
        const face = RUNE_LAYOUT[k];
        const key = `rune:${spec.side}:${face}:${shapes ? 1 : 0}`;
        const ink = spec.side === 'hero' ? INK_HERO[face] : INK_FOE[face];
        mats.push(
          this.template(key, () => paintFace(STYLES[spec.side], glyphMask(face, shapes), ink, k * 31 + (spec.side === 'foe' ? 7 : 1)), spec.side)
        );
      } else {
        const v = D6_LAYOUT[k];
        mats.push(this.template(`d6:${v}`, () => paintFace(STYLES.d6, pipMask(v), '#f6f0e4', v * 17), 'd6'));
      }
    }
    // the face that ends up on top gets its own clone so it can glow alone
    const topMat = mats[topIndex].clone();
    mats[topIndex] = topMat;
    return { mats, topMat };
  }

  private removeDice() {
    for (const d of this.dice) {
      this.scene.remove(d.mesh, d.shadow, d.halo);
      d.topMat.dispose();
      d.haloMat.dispose();
      (d.shadow.material as THREE.Material).dispose();
    }
    this.dice = [];
  }

  /** Finish any running roll immediately (resolves its promise). */
  private settleNow() {
    if (!this.pending) return;
    for (const d of this.dice) this.pose(d, 1);
    const p = this.pending;
    this.pending = null;
    p();
  }

  /** Fit the camera to the layout of `n` dice. */
  private frame(n: number) {
    const rows = n <= 4 ? 1 : 2;
    const perRow = Math.max(3, Math.ceil(Math.max(1, n) / rows));
    const width = perRow * SPACING + 0.7;
    const depth = rows * 1.65 + 0.9;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const tanV = Math.tan(fov / 2);
    const elev = THREE.MathUtils.degToRad(58);
    const distW = width / 2 / (tanV * this.camera.aspect) + 0.5;
    const distH = (depth * Math.sin(elev) + SIZE * Math.cos(elev)) / 2 / tanV + 0.5;
    const dist = Math.max(distW, distH);
    this.camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
    this.camera.lookAt(0, 0.15, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Place a die at normalised time u (0 = thrown, 1 = at rest). */
  private pose(d: Die, u: number) {
    u = clamp01(u);
    const remain = (1 - u) ** 2.2;
    // roll: remaining angle about the edge axis, with a small settling rock
    let angle = flop(d.turns * (1 - u) ** 2);
    if (u > 0.84 && u < 1) {
      const s = (u - 0.84) / 0.16;
      angle -= 0.07 * Math.sin(s * Math.PI * 2) * (1 - s);
    }
    const yaw = d.yaw * (1 - u) ** 3;
    _q.setFromAxisAngle(d.axis, -angle);
    _q2.setFromAxisAngle(_up, yaw);
    d.mesh.quaternion.copy(_q2).multiply(_q).multiply(d.qFinal);
    const air = airborne(u, d.drop);
    const lift = support(angle) - HALF;
    d.mesh.position.set(
      d.final.x - d.dir.x * d.travel * remain,
      HALF + lift + air,
      d.final.z - d.dir.z * d.travel * remain
    );
    d.shadow.position.set(d.mesh.position.x, 0.002, d.mesh.position.z);
    d.shadow.scale.setScalar(1.55 * (1 + air * 0.22));
    (d.shadow.material as THREE.MeshBasicMaterial).opacity = 1 / (1 + air * 0.7);
  }

  private kick() {
    if (!this.ownsRenderer || this.raf || this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private stepSimulation(now: number): boolean {
    let busy = false;

    if (this.fadeStart > 0 && this.fadeDur > 0) {
      const k = Math.min(1, (now - this.fadeStart) / this.fadeDur);
      if (k >= 1) {
        this.clear();
        return false;
      }
      const s = 1 - k * k;
      for (const d of this.dice) {
        d.mesh.scale.setScalar(s);
        d.halo.scale.setScalar(2.1 * s);
        (d.shadow.material as THREE.MeshBasicMaterial).opacity = s;
        d.haloMat.opacity *= s;
      }
      busy = true;
    }

    if (this.pending) {
      const BOUNCE_U = [0.36, 0.6, 0.75];
      const BOUNCE_I = [1.0, 0.55, 0.25];
      for (const d of this.dice) {
        const u = (now - this.rollStart - d.delay) / d.dur;
        this.pose(d, u);
        if (this.onBounce && !this.steady) {
          while (d.bounces < BOUNCE_U.length && u >= BOUNCE_U[d.bounces]) {
            const bi = d.bounces++;
            const pan = Math.max(-0.7, Math.min(0.7, d.final.x / 4));
            this.onBounce(BOUNCE_I[bi], pan, d.kind);
          }
        }
      }
      if (now >= this.rollEnd) {
        for (const d of this.dice) this.pose(d, 1);
        const p = this.pending;
        this.pending = null;
        p();
      } else busy = true;
    }

    for (const d of this.dice) {
      if (d.tone === 'none') {
        // Gently dim uncounted/miss dice once highlight() marks combat results so movement d6 rolls stay bright
        if (this.highlighted && !this.pending) {
          const dtDim = this.steady ? 1 : Math.min(1, (now - this.dimStart) / 0.22);
          d.topMat.emissiveIntensity = 0;
          d.topMat.color.copy(WHITE).lerp(MISS_DIM, dtDim);
          if (dtDim < 1 && !this.steady) busy = true;
        }
        continue;
      }
      const t = now - d.glowStart;
      // ramp in, two soft pulses, then hold steady
      const ramp = Math.min(1, t / 0.22);
      const pulse = t < 1.3 && !this.steady ? 0.35 * Math.sin((t / 1.3) * Math.PI * 4) * (1 - t / 1.3) : 0;
      d.topMat.emissiveIntensity = (2.6 + pulse * 3) * ramp;
      d.haloMat.opacity = (0.75 + pulse) * ramp;
      if (this.fadeStart <= 0) d.halo.scale.setScalar(2.1 + pulse * 0.4);
      if (t < 1.3) busy = true;
    }

    return busy;
  }

  /** Called by World.frame when sharing the main WebGL context. No-op when idle. */
  stepAndRender(nowSec: number) {
    if (this.disposed || this.ownsRenderer || this.dice.length === 0) return;
    this.stepSimulation(nowSec);
    if (this.dice.length === 0) return;
    const vp = this.getViewport?.();
    if (!vp || vp.w < 2 || vp.h < 2) return;
    if (Math.abs(vp.w - this.lastVpW) > 0.5 || Math.abs(vp.h - this.lastVpH) > 0.5) {
      this.lastVpW = vp.w;
      this.lastVpH = vp.h;
      this.camera.aspect = vp.w / vp.h;
      this.frame(this.count);
    }
    const r = this.renderer;
    const prevAutoClear = r.autoClear;
    const prevExposure = r.toneMappingExposure;
    const prevShadow = r.shadowMap.enabled;
    const prevScissor = r.getScissorTest();
    r.setRenderTarget(null);
    r.autoClear = false;
    r.shadowMap.enabled = false;
    r.toneMappingExposure = 1.05;
    r.setScissorTest(true);
    const vy = Math.max(0, vp.fullH - (vp.y + vp.h));
    r.setViewport(vp.x, vy, vp.w, vp.h);
    r.setScissor(vp.x, vy, vp.w, vp.h);
    r.clearDepth();
    r.render(this.scene, this.camera);
    r.setScissorTest(prevScissor);
    r.setViewport(0, 0, vp.fullW, vp.fullH);
    r.autoClear = prevAutoClear;
    r.toneMappingExposure = prevExposure;
    r.shadowMap.enabled = prevShadow;
  }

  private tick = () => {
    this.raf = 0;
    if (this.disposed || !this.ownsRenderer) return;
    const busy = this.stepSimulation(performance.now() / 1000);
    this.render();
    if (busy) this.kick();
  };

  private render() {
    if (!this.ownsRenderer) return;
    this.renderer.render(this.scene, this.camera);
  }
}
