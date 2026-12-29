// A figure that has had enough: it does not fall, it sits down where it is and lets its head hang.
// Any skeleton of the figures can (they share their bones' names), over whatever its clips do.

import * as THREE from 'three';

/** How far each part leans forward, in turns of the body (radians), and which goes down with it. */
const BOWS: ReadonlyArray<readonly [bone: string, bow: number]> = [
  ['torso', 0.3],
  ['head', 0.42],
  ['armL', 0.25],
  ['armR', 0.25],
];
/** How far its hips come down, as a share of its height. */
const DOWN = 0.2;
export const SIT_SECONDS = 1.7;

const X = new THREE.Vector3(1, 0, 0);
const [Q, TURN, V, S] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];

export class Seated {
  private bones: Array<{ bone: THREE.Object3D; bow: number; q: THREE.Quaternion; p: THREE.Vector3 }>;
  private t = 0;
  private posed = false;

  constructor(private model: THREE.Object3D, private height: number) {
    this.bones = [['hips', 0] as const, ...BOWS].flatMap(([name, bow]) => {
      const bone = model.getObjectByName(name);
      return bone ? [{ bone, bow, q: new THREE.Quaternion(), p: new THREE.Vector3() }] : [];
    });
  }

  /** Before the clips move the bones: the clips leave alone what they do not change, so the pose comes off first. */
  lift() {
    if (this.posed)
      for (const { bone, q, p } of this.bones) {
        bone.quaternion.copy(q);
        bone.position.copy(p);
      }
    this.posed = false;
  }

  /** After the clips: the pose laid over them, sinking in at first. */
  lay(dt: number) {
    this.t = Math.min(1, this.t + dt / SIT_SECONDS);
    const k = this.t * this.t * (3 - 2 * this.t);
    this.posed = true;
    for (const { bone, bow, q, p } of this.bones) {
      q.copy(bone.quaternion);
      p.copy(bone.position);
      // the parent's turn and size within the model
      Q.identity();
      S.setScalar(1);
      for (let o = bone.parent; o && o !== this.model; o = o.parent) {
        Q.premultiply(o.quaternion);
        S.multiply(o.scale);
      }
      if (bow) bone.quaternion.premultiply(TURN.setFromAxisAngle(V.copy(X).applyQuaternion(Q.clone().invert()), bow * k));
      else bone.position.add(V.set(0, -DOWN * this.height * k, 0).applyQuaternion(Q.invert()).divide(S));
    }
  }
}
