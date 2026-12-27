// The view over the vale's map: a camera that glides over the land after fingers, wheel and company,
// and comes close when somebody is met.

import * as THREE from 'three';
import { SHEET, toWorld, UNIT, type Land, type Pt } from './land';

/** How steeply the view looks down: over the land, and close to somebody met. */
const PITCH = { over: 0.92, close: 0.66 };
const DIST = { min: 4.5, start: 9.5, max: 17, maxTall: 26, survey: 120, met: 3.7 };
const AXES = ['x', 'z', 'd', 'y', 'tilt'] as const;

export interface View {
  readonly cam: THREE.PerspectiveCamera;
  /** Where it looks, from how far off and how steeply. */
  readonly eye: Readonly<Record<(typeof AXES)[number], number>>;
  /** Something changed that must be drawn, and named, anew. */
  moved: boolean;
  /** Whether it was opened yet. */
  readonly opened: boolean;
  /** A finger is down, or it still glides. */
  busy(): boolean;
  /** Towards a point of the sheet (`far`: from this far off). */
  follow(at: Pt, far?: number): void;
  /** Close to a point between the company and somebody of a size (1: a person). */
  approach(at: Pt, size: number): void;
  /** Back from there to where it was. */
  withdraw(): void;
  /** Its first look, at once; `met`: it is close to somebody already. */
  open(at: Pt, met: boolean): void;
  /** Far enough off for all of the land to stand in `w` × `h` pixels round the middle of the view. */
  whole(w: number, h: number): void;
  /** Glides a share `k` of the way. */
  ease(k: number): void;
  /** Puts the camera where it is now. */
  aim(): void;
  /** Fits a canvas of this size, of which panels cover `padR` and `padB` pixels at the right and bottom. */
  fit(w: number, h: number, padR: number, padB: number): void;
  /** A point of the world in pixels of the canvas. */
  onScreen(p: THREE.Vector3): Pt;
  dispose(): void;
}

/** `onTap`: the canvas was touched at these pixels, without a drag. `survey`: it may stand as far off as `whole` needs. */
export function createView(canvas: HTMLCanvasElement, land: Land, onTap: (x: number, y: number) => void, survey = false): View {
  const cam = new THREE.PerspectiveCamera(32, 1, 0.5, survey ? 160 : 60);
  const [W, H] = [SHEET.w * UNIT, SHEET.h * UNIT];
  const eye = { x: 0, z: 0, d: DIST.start, y: 0.4, tilt: PITCH.over };
  const goal = { ...eye };
  /** How far off the view was before it came close to somebody. */
  let back = 0;
  let [vw, vh] = [1, 1];
  let opened = false;
  const v = new THREE.Vector3();
  const clampGoal = () => {
    goal.d = Math.min(survey ? DIST.survey : vw < vh ? DIST.maxTall : DIST.max, Math.max(back ? DIST.met : DIST.min, goal.d));
    goal.x = Math.min(W / 2 - 0.5, Math.max(-W / 2 + 0.5, goal.x));
    goal.z = Math.min(H / 2 + 0.4, Math.max(-H / 2 + 0.6, goal.z));
    // the view rises with the land, or a high place would not be where one looks
    goal.y = land.lie(goal.x / UNIT + SHEET.w / 2, goal.z / UNIT + SHEET.h / 2) + 0.12;
  };

  const touches = new Map<number, Pt>();
  let travelled = 0;
  let spread = 0;
  const scale = () => (2 * Math.tan((cam.fov * Math.PI) / 360) * eye.d) / vh;
  const local = (e: PointerEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, local(e));
    if (touches.size === 1) travelled = 0;
    spread = 0;
  };
  const move = (e: PointerEvent) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    const now = local(e);
    touches.set(e.pointerId, now);
    const share = touches.size;
    const [dx, dy] = [(now[0] - was[0]) / share, (now[1] - was[1]) / share];
    travelled += Math.hypot(dx, dy);
    goal.x -= dx * scale();
    goal.z -= (dy * scale()) / Math.sin(eye.tilt);
    if (share === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread) goal.d *= spread / d;
      spread = d;
      travelled = 99;
    }
    clampGoal();
  };
  const up = (e: PointerEvent) => {
    if (!touches.delete(e.pointerId) || e.type === 'pointercancel' || touches.size || travelled > 8) return;
    onTap(...local(e));
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    goal.d *= Math.exp(e.deltaY * 0.0012);
    clampGoal();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  const view: View = {
    cam,
    eye,
    moved: true,
    get opened() {
      return opened;
    },
    busy: () => touches.size > 0 || AXES.some((a) => Math.abs(goal[a] - eye[a]) >= 0.0005),
    follow(at, far) {
      if (far) goal.d = far;
      [goal.x, goal.z] = toWorld(...at);
      clampGoal();
    },
    approach(at, size) {
      if (opened && !back) back = goal.d;
      // (both must fit in a narrow view)
      goal.d = DIST.met * (vw < vh ? 1.75 : 1);
      goal.tilt = PITCH.close;
      view.follow(at);
      // (at the height of their heads rather than their feet)
      goal.y += 0.12 + (size - 1) * 0.35;
    },
    withdraw() {
      if (back) [goal.d, back] = [back, 0];
      goal.tilt = PITCH.over;
    },
    open(at, met) {
      opened = true;
      // a tall, narrow view stands further back, so the next places on the road show at its sides
      const far = vw < vh ? 21 : DIST.start;
      if (met) back = far;
      else {
        goal.d = far;
        view.follow(at);
      }
      Object.assign(eye, goal);
      view.moved = true;
    },
    whole(w, h) {
      // the near edge asks for the most room: a unit there is `pixels / (d - near)` wide
      const near = (H / 2) * Math.cos(PITCH.over);
      const pixels = vh / 2 / Math.tan((cam.fov * Math.PI) / 360);
      goal.d = near + pixels * Math.max(W / w, (H * Math.sin(PITCH.over)) / h) * 1.03;
      [goal.x, goal.z] = [0, 0];
      clampGoal();
    },
    ease(k) {
      for (const a of AXES) {
        const d = goal[a] - eye[a];
        if (Math.abs(d) < 0.0005) continue;
        eye[a] += d * k;
        view.moved = true;
      }
    },
    aim() {
      cam.position.set(eye.x, eye.y + Math.sin(eye.tilt) * eye.d, eye.z + Math.cos(eye.tilt) * eye.d);
      cam.lookAt(eye.x, eye.y, eye.z);
    },
    fit(w, h, padR, padB) {
      [vw, vh] = [w, h];
      cam.aspect = vw / vh;
      // the middle of the view is the middle of what the panels leave free
      cam.setViewOffset(vw, vh, padR / 2, padB / 2, vw, vh);
      cam.updateProjectionMatrix();
      view.moved = true;
    },
    onScreen(p) {
      v.copy(p).project(cam);
      return [((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh];
    },
    dispose() {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
  return view;
}
