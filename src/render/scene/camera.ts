// The table camera: orbit controls, gliding to follow the action, the view presets and the
// keyboard moves, shake, and the time effects of a big hit (slow motion with a lean towards
// the blow, hit-stop). Works in world space; the World turns tiles into points.

import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { smooth01 } from '../../lib/math';

export type CameraView = 'table' | 'iso' | 'top' | 'hero';

/** Camera presets: polar angle from vertical, distance, and azimuth (null keeps the current one). */
const PRESETS: Record<CameraView, { polar: number; dist: number; az: number | null }> = {
  table: { polar: 0.72, dist: 14.5, az: 0 },
  iso: { polar: 0.85, dist: 16, az: Math.PI / 4 },
  top: { polar: 0.3, dist: 19, az: null },
  hero: { polar: 1.02, dist: 7.5, az: null },
};

/** How far from straight down an upright screen looks at the start: steep, so the ground fills it. */
const UPRIGHT_POLAR = 0.6;

const FOLLOW_D = new THREE.Vector3();
const FOLLOW_P = new THREE.Vector3();
const FRAME_C = new THREE.Vector3();
const FRAME_P = new THREE.Vector3();

export class CameraRig {
  private follow = new THREE.Vector3();
  private following = false;
  private shakeAmt = 0;
  private shakeTime = 0;
  private shakePhase = 0;
  private shakeOffset = new THREE.Vector3();
  /** Slow motion (a killing blow): real seconds elapsed, length, lowest time scale, and where to lean the camera. */
  private slow: { t: number; dur: number; low: number; at: THREE.Vector3; push: number } | null = null;
  /** Real seconds of hit-stop left (a critical hit). */
  private freeze = 0;
  private pushOffset = new THREE.Vector3();
  private appliedPush = new THREE.Vector3();
  /** The board's size, to keep the view over it (null before a quest is loaded). */
  private bounds: { w: number; h: number } | null = null;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private controls: OrbitControls,
    private opts: { readonly reducedMotion: boolean; readonly shake: boolean },
    private tween: (dur: number, fn: (k: number) => void) => Promise<void>,
  ) {
    controls.addEventListener('start', () => (this.following = false));
  }

  /**
   * A new quest: frames the party at `p` and what they see round it (`seen`), with nothing left over
   * (shake, lean, slow motion) from the last one. An upright screen looks down more steeply, from as
   * far as the room's width asks.
   */
  reset(bounds: { w: number; h: number }, p: THREE.Vector3, seen: THREE.Box3) {
    this.bounds = bounds;
    this.slow = null;
    this.freeze = 0;
    this.shakeAmt = 0;
    this.shakeOffset.set(0, 0, 0);
    this.pushOffset.set(0, 0, 0);
    this.appliedPush.set(0, 0, 0);
    const mid = seen.getCenter(FRAME_C).setY(p.y).sub(p).multiplyScalar(0.6).clampLength(0, 2.2).add(p);
    this.controls.target.copy(mid);
    const { aspect, fov } = this.camera;
    if (aspect < 1) {
      const across = Math.min(seen.max.x - seen.min.x, 8) + 1.6;
      const dist = THREE.MathUtils.clamp(across / 2 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect), 10.5, 12.6);
      this.camera.position.set(mid.x, dist * Math.cos(UPRIGHT_POLAR), mid.z + dist * Math.sin(UPRIGHT_POLAR));
    } else this.camera.position.set(mid.x, 8.6, mid.z + 7.4);
    this.controls.update();
  }

  /** Glides to `p` (at once when `instant` or under reduced motion). */
  focus(p: THREE.Vector3, instant = false) {
    this.follow.copy(p);
    this.following = true;
    if (instant || this.opts.reducedMotion) this.moveTarget(p);
  }

  /**
   * If any of these points is off screen (or near an edge), glide to their centre, so a
   * spotted foe is not left outside a narrow phone view.
   */
  frame(points: THREE.Vector3[]) {
    if (!points.length) return;
    const c = FRAME_C.set(0, 0, 0);
    let outside = false;
    for (const p of points) {
      c.add(p);
      FRAME_P.copy(p).project(this.camera);
      if (Math.abs(FRAME_P.x) > 0.82 || Math.abs(FRAME_P.y) > 0.75) outside = true;
    }
    if (!outside) return;
    c.divideScalar(points.length);
    this.follow.copy(c);
    this.following = true;
    if (this.opts.reducedMotion) this.moveTarget(c);
  }

  /** Where a point of the board is in the canvas, in CSS pixels (null: behind the camera or off the screen). */
  screenOf(p: THREE.Vector3, w: number, h: number): { x: number; y: number } | null {
    FRAME_P.copy(p).project(this.camera);
    if (FRAME_P.z > 1 || Math.abs(FRAME_P.x) > 1 || Math.abs(FRAME_P.y) > 1) return null;
    return { x: ((FRAME_P.x + 1) / 2) * w, y: ((1 - FRAME_P.y) / 2) * h };
  }

  /** Moves a point up the screen by so many tiles: where the top of a sprite that tall stands. */
  raise(p: THREE.Vector3, tiles: number): THREE.Vector3 {
    return p.addScaledVector(FRAME_P.setFromMatrixColumn(this.camera.matrixWorld, 1), tiles);
  }

  /** The same, off the screen too: a point behind the camera is thrown out to the side it lies on. */
  directionOf(p: THREE.Vector3, w: number, h: number): { x: number; y: number } {
    FRAME_P.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = FRAME_P.z > -0.1;
    if (behind) return { x: FRAME_P.x > 0 ? w * 9 : -w * 9, y: h * 9 };
    FRAME_P.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((FRAME_P.x + 1) / 2) * w, y: ((1 - FRAME_P.y) / 2) * h };
  }

  keepInView(p: THREE.Vector3) {
    if (this.controls.target.distanceTo(p) > 3.2) {
      this.follow.copy(p);
      this.following = true;
    }
  }

  private moveTarget(p: THREE.Vector3) {
    const delta = p.clone().sub(this.controls.target);
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  /** Eases to a preset view (the World focuses the active hero first for 'hero'). */
  setView(v: CameraView) {
    const p = PRESETS[v];
    const off = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    const from = { polar: sph.phi, dist: sph.radius, az: sph.theta };
    let toAz = p.az ?? from.az;
    toAz = from.az + Math.atan2(Math.sin(toAz - from.az), Math.cos(toAz - from.az));
    this.following = v === 'hero';
    void this.tween(this.opts.reducedMotion ? 0.01 : 0.7, (k) => {
      const e = smooth01(k);
      const s = new THREE.Spherical(from.dist + (p.dist - from.dist) * e, from.polar + (p.polar - from.polar) * e, from.az + (toAz - from.az) * e);
      this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(s));
    });
  }

  /** Keyboard camera: pan in screen-aligned ground axes, rotate, zoom. */
  pan(right: number, forward: number) {
    this.following = false;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const d = side.multiplyScalar(right).add(dir.multiplyScalar(forward));
    this.moveTarget(this.controls.target.clone().add(d));
    this.clampTarget();
  }

  rotate(angle: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    this.camera.position.copy(this.controls.target).add(off);
  }

  zoom(f: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(off.length() * f, this.controls.minDistance, this.controls.maxDistance);
    off.setLength(len);
    this.camera.position.copy(this.controls.target).add(off);
  }

  private clampTarget() {
    if (!this.bounds) return;
    const t = this.controls.target;
    const hx = this.bounds.w / 2 + 1;
    const hz = this.bounds.h / 2 + 1;
    const cx = THREE.MathUtils.clamp(t.x, -hx, hx);
    const cz = THREE.MathUtils.clamp(t.z, -hz, hz);
    if (cx !== t.x || cz !== t.z) this.moveTarget(new THREE.Vector3(cx, t.y, cz));
  }

  shake(amount: number) {
    if (!this.opts.shake || this.opts.reducedMotion) return;
    if (amount >= this.shakeAmt) this.shakePhase = Math.random() * Math.PI * 2;
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  /**
   * A killing blow's beat: the world's animations slow to about a third for `dur` real
   * seconds while the camera leans a little towards `at`, then all eases back. Nothing
   * under reduced motion; the camera is never left displaced.
   */
  slowMo(at: THREE.Vector3, dur = 0.5, low = 0.35) {
    if (this.opts.reducedMotion) return;
    const dist = this.camera.position.distanceTo(at);
    this.slow = { t: 0, dur, low, at: at.clone(), push: THREE.MathUtils.clamp(dist * 0.08, 0.4, 1.3) };
  }

  /** A short freeze of every animation (hit-stop), in real seconds. */
  hitStop(sec: number) {
    if (this.opts.reducedMotion) return;
    this.freeze = Math.max(this.freeze, sec);
  }

  /** Ends slow motion and hit-stop at once (reduced motion turned on). */
  stopTimeEffects() {
    this.slow = null;
    this.freeze = 0;
  }

  /** This frame's animation time scale (1 normally); advances slow motion and hit-stop by real time. */
  timeScale(dt: number) {
    let k = 1;
    let lean = 0;
    if (this.freeze > 0) {
      this.freeze -= dt;
      k = 0.03;
    }
    const s = this.slow;
    if (s) {
      s.t += dt;
      const u = s.t / s.dur;
      if (u >= 1) this.slow = null;
      else {
        // drop fast, hold, ease back over the last 40%
        const e = u < 0.12 ? u / 0.12 : u > 0.6 ? 1 - THREE.MathUtils.smoothstep(u, 0.6, 1) : 1;
        k = Math.min(k, 1 - (1 - s.low) * e);
        lean = e;
      }
    }
    if (s && lean > 0) {
      FOLLOW_D.subVectors(s.at, this.camera.position);
      const len = FOLLOW_D.length();
      this.pushOffset.copy(FOLLOW_D).multiplyScalar(len > 1e-4 ? (s.push * lean) / len : 0);
    } else this.pushOffset.set(0, 0, 0);
    return k;
  }

  /** Per frame, in real time: follow, the orbit controls, shake and the slow-motion lean. */
  update(realDt: number) {
    this.camera.position.sub(this.shakeOffset).sub(this.appliedPush);
    if (this.following) {
      const d = FOLLOW_D.copy(this.follow).sub(this.controls.target);
      if (d.length() < 0.02 || this.opts.reducedMotion) {
        this.following = false;
        this.moveTarget(FOLLOW_P.copy(this.follow));
      } else this.moveTarget(FOLLOW_P.copy(this.controls.target).add(d.multiplyScalar(Math.min(1, realDt * 4))));
    }
    this.controls.update();
    this.clampTarget();
    if (this.shakeAmt > 0.001) {
      // Damped sinusoidal spring shake feels weightier and smoother than raw random jitter
      this.shakeTime += realDt;
      this.shakeAmt *= Math.pow(0.015, realDt);
      const w = 36;
      const sx = Math.sin(this.shakeTime * w + this.shakePhase);
      const sy = Math.cos(this.shakeTime * (w * 0.87) + this.shakePhase * 1.7);
      const sz = Math.sin(this.shakeTime * (w * 1.13) + this.shakePhase * 0.5);
      this.shakeOffset.set(sx * this.shakeAmt * 0.55, sy * this.shakeAmt * 0.35, sz * this.shakeAmt * 0.45);
    } else {
      this.shakeTime = 0;
      this.shakeOffset.set(0, 0, 0);
    }
    this.camera.position.add(this.shakeOffset);
    // the slow-motion lean, measured from the camera's own place, removed again next frame
    this.appliedPush.copy(this.pushOffset);
    this.camera.position.add(this.appliedPush);
  }
}
