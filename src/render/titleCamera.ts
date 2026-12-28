// The menu scene's camera. The title's view of the city drifts on a slow dolly; the company and the war table
// have fixed shots. The camera glides to the wanted shot, and a view offset keeps the subject clear
// of the screen's panels (`shift`: where the subject sits, as a fraction of the screen from its centre).
import * as THREE from 'three';
import { clamp01 } from '../lib/math';
import type { CameraShot } from './menuStages';

const LOOP = 48; // seconds for one slow push in and back
const FROM = new THREE.Vector3(1.6, 2.9, 14.6);
const TO = new THREE.Vector3(2.5, 2.5, 12.9);
const LOOK_FROM = new THREE.Vector3(3.1, 4.5, -10);
const LOOK_TO = new THREE.Vector3(3.6, 4.7, -10);

export class TitleCamera {
  private wantPos = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private shift = new THREE.Vector2();
  private wantShift = new THREE.Vector2();
  /** How much of a phone held upright the screen is, 0 to 1. */
  private tall = 0;
  private viewW = 1;
  private viewH = 1;
  private snapped = false;

  /** `shotNow`: the fixed shot of the stage on show, null for the title's view. */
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
    this.tall = clamp01((1.45 - aspect) / 0.75);
    this.applyOffset();
    camera.updateProjectionMatrix();
  }

  /** The next view is another place: go there at once. */
  cut() {
    this.snapped = false;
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
    this.zoom(shot ? 48 + clamp01((1.2 - this.camera.aspect) / 0.6) * 14 : 40 + this.tall * 28);
    if (!shot) return this.aimAtCity(t, still);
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

  private aimAtCity(t: number, still: boolean) {
    const { wantPos, wantLook, tall } = this;
    const k = still ? 0.45 : 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP);
    wantPos.lerpVectors(FROM, TO, k);
    wantLook.lerpVectors(LOOK_FROM, LOOK_TO, k);
    if (!still) {
      wantPos.x += Math.sin((2 * Math.PI * t) / (LOOP / 2)) * 0.22;
      wantPos.y += Math.sin((2 * Math.PI * t) / (LOOP / 3)) * 0.07;
    }
    // on a phone held upright the menu fills the lower half: look at the city, low enough that it stands over it
    wantPos.x += tall * 2.2;
    wantLook.x += tall * 2.9;
    wantLook.y -= tall * 4.75;
  }

  private zoom(fov: number) {
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private applyOffset() {
    const { camera, shift, viewW, viewH } = this;
    if (Math.abs(shift.x) < 1e-4 && Math.abs(shift.y) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(viewW, viewH, -shift.x * viewW, -shift.y * viewH, viewW, viewH);
  }
}
