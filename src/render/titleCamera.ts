// The title backdrop's camera. The gate shot drifts on a slow dolly; the company and the war table
// have fixed shots. The camera glides to the wanted shot, and a view offset keeps the subject clear
// of the screen's panels (`shift`: where the subject sits, as a fraction of the screen from its centre).
import * as THREE from 'three';
import { clamp01 } from '../lib/math';
import type { CameraShot } from './menuStages';

const LOOP = 40; // seconds for one dolly ping-pong
const GATE_FROM = new THREE.Vector3(-6.8, 4.6, 25);
const GATE_TO = new THREE.Vector3(-5.0, 4.1, 19.5);
const GATE_LOOK_FROM = new THREE.Vector3(-3.0, 5.0, -2);
const GATE_LOOK_TO = new THREE.Vector3(-2.3, 4.7, -2);

export class TitleCamera {
  private wantPos = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private shift = new THREE.Vector2();
  private wantShift = new THREE.Vector2();
  private portraitShift = 0;
  private viewW = 1;
  private viewH = 1;
  private snapped = false;

  /** `shotNow`: the fixed shot of the stage on show, null at the gate. */
  constructor(
    private camera: THREE.PerspectiveCamera,
    private shotNow: () => CameraShot | null
  ) {}

  /** Moves the subject to `x`, `y` (the camera glides there). */
  setShift([x, y]: readonly [number, number]) {
    this.wantShift.set(x, y);
  }

  /** Frames a `w` by `h` screen; a tall or narrow one gets a wider vertical view, to keep the gate in. */
  resize(w: number, h: number) {
    const { camera } = this;
    const aspect = w / h;
    camera.aspect = aspect;
    this.viewW = w;
    this.viewH = h;
    camera.fov = aspect < 1.2 ? 48 + Math.min(1, (1.2 - aspect) / 0.6) * 14 : 48;
    this.portraitShift = clamp01((1.45 - aspect) / 0.75) * 5.2;
    this.applyOffset();
    camera.updateProjectionMatrix();
  }

  /** The view at time `t`, `dt` after the last. The first frame, reduced motion and stills jump; otherwise it glides. */
  place(t: number, dt: number, still: boolean) {
    this.aim(t, still);
    const k = !this.snapped || still ? 1 : 1 - Math.exp(-dt * 2.2);
    this.snapped = true;
    this.pos.lerp(this.wantPos, k);
    this.look.lerp(this.wantLook, k);
    this.shift.lerp(this.wantShift, k);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this.applyOffset();
  }

  private aim(t: number, still: boolean) {
    const { wantPos, wantLook } = this;
    const shot = this.shotNow();
    if (!shot) return this.aimAtGate(t, still);
    wantPos.copy(shot.pos);
    wantLook.copy(shot.look);
    // narrow screens see less across: step back so the subject still fits
    const back = Math.min(1.45, Math.max(1, 0.75 / this.camera.aspect));
    if (back > 1) wantPos.sub(wantLook).multiplyScalar(back).add(wantLook);
    if (!still) {
      // a breath of handheld drift
      wantPos.x += Math.sin(t * 0.21) * 0.06;
      wantPos.y += Math.sin(t * 0.17) * 0.04;
    }
  }

  private aimAtGate(t: number, still: boolean) {
    const { wantPos, wantLook, portraitShift } = this;
    const k = still ? 0.45 : 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP);
    wantPos.lerpVectors(GATE_FROM, GATE_TO, k);
    wantLook.lerpVectors(GATE_LOOK_FROM, GATE_LOOK_TO, k);
    if (!still) {
      wantPos.x += Math.sin((2 * Math.PI * t) / (LOOP / 2)) * 0.28;
      wantPos.y += Math.sin((2 * Math.PI * t) / (LOOP / 3)) * 0.1;
      wantLook.x += Math.sin((2 * Math.PI * t) / (LOOP / 2) + 0.8) * 0.12;
    }
    // on portrait screens the menu sits centre-bottom: bring the gate to the middle
    wantPos.x += portraitShift;
    wantLook.x += portraitShift * 1.05;
  }

  private applyOffset() {
    const { camera, shift, viewW, viewH } = this;
    if (Math.abs(shift.x) < 1e-4 && Math.abs(shift.y) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(viewW, viewH, -shift.x * viewW, -shift.y * viewH, viewW, viewH);
  }
}
