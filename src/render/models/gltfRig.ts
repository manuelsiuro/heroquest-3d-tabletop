// The Rig that plays a figure's model (figureAssets.ts). A model carries its mesh, textures,
// skeleton and clips (idle, walk, attack, shoot, cast, hit, death, cheer); the base's ring, the hit
// flash and the ash dissolve are added in its shader (rigShader.ts), the highlight ring, the contact
// shadow, the casting flare, the boss aura and the ash as things of their own (rigParts.ts).

import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { FigureLook, Rig, RigAnim, RigOptions } from '../types';
import { clamp01, rng } from '../../lib/math';
import { figureAsset, type FigureAsset } from './figureAssets';
import { lungeAt, STRIKE_AT } from './motion';
import { AURA_OPACITY, type Aura, bossAura, castingFlare, contactShadow, highlightRing, RisingAsh, SHADOW_OPACITY } from './rigParts';
import { Seated, SIT_SECONDS } from './seated';
import { patchRig, type RigUniforms, rigUniforms } from './rigShader';

const DISSOLVE = 1.0;
/** How far a figure drives forward into a blow, in tiles. */
const LUNGE = 0.2;
/** Where in a blow's wind-up a guard holds still, as a share of the way to the strike. */
const WIND_UP = 0.55;
const TINT = new THREE.Color();
const ASH_COUNT = 48;

export type FigureStyle = 'hero' | 'monster' | 'companion';

/** Monsters of one kind differ a little in tone. */
const toneOf = (r: () => number) => new THREE.Color().setRGB(0.9 + r() * 0.16, 0.9 + r() * 0.16, 0.9 + r() * 0.16);

class GltfRig implements Rig {
  root = new THREE.Group();
  height: number;
  private scaleG = new THREE.Group();
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private idle: THREE.AnimationAction;
  private walk: THREE.AnimationAction;
  private shot: THREE.AnimationAction | null = null;
  private mats: THREE.MeshStandardMaterial[] = [];
  private meshes: THREE.Mesh[] = [];
  private owned: Array<{ dispose(): void }> = [];
  private U: RigUniforms;
  private anim: RigAnim | null = null;
  private animT = 0;
  private animDur = 0;
  private walkW = 0;
  private moving = false;
  private dead = false;
  /** Lying down, not dead: the death clip held at its end. */
  private down = false;
  private fall: THREE.AnimationAction | null = null;
  private seated?: Seated;
  private highlight: 0 | 1 | 2 = 0;
  private ring: ReturnType<typeof highlightRing>;
  private flare: THREE.Sprite;
  private aura?: Aura;
  private ash?: RisingAsh;
  private shadow: ReturnType<typeof contactShadow>;
  private seedPhase: number;
  private flash = 0;
  /** The colour of the next flash (a hit flashes red; `pulse` picks another). */
  private flashCol = new THREE.Color(1.25, 0.1, 0.05);
  /** The rim the figure always has (a boss's ember rim), before any tint. */
  private baseRim = new THREE.Color(0, 0, 0);
  private bodyH: number;
  /** On guard: the raised weapon (made the first time), and how much of it shows. */
  private onGuard = false;
  private stance?: THREE.AnimationAction;
  private stanceW = 0;
  /** Where a blow pushed it, off its tile's centre (world space), and how fast it slides. */
  private push = new THREE.Vector2();
  private pushV = new THREE.Vector2();

  constructor(private asset: FigureAsset, private opts: RigOptions, style: FigureStyle) {
    const r = rng(opts.seed * 7919 + 13);
    this.seedPhase = r() * Math.PI * 2;
    const scale = (opts.boss ? 1.25 : 1) * (style === 'monster' ? 0.97 + r() * 0.06 : 1);
    this.bodyH = asset.height;
    this.height = asset.height * scale;
    this.root.name = 'rig';
    this.scaleG.scale.setScalar(scale);
    this.root.add(this.scaleG);

    this.U = rigUniforms(this.height, asset.baseR * scale);
    if (opts.boss) this.U.uRim.value.set('#ff6a1a').multiplyScalar(0.25);
    this.baseRim.copy(this.U.uRim.value);

    this.model = SkeletonUtils.clone(asset.scene);
    this.scaleG.add(this.model);
    this.dyeModel(style === 'monster' && !opts.boss ? toneOf(r) : null);
    this.boundMeshes();

    this.mixer = new THREE.AnimationMixer(this.model);
    this.idle = this.mixer.clipAction(asset.clips.idle);
    this.idle.time = (this.seedPhase / (Math.PI * 2)) * asset.clips.idle.duration;
    this.idle.play();
    this.walk = this.mixer.clipAction(asset.clips.walk);
    this.walk.setEffectiveWeight(0);
    this.walk.play();

    this.shadow = contactShadow(asset.baseR);
    this.ring = highlightRing(asset.baseR);
    this.scaleG.add(this.shadow, this.ring);
    this.flare = castingFlare(asset.flare);
    const focus = this.model.getObjectByName('focus');
    if (focus) focus.add(this.flare);
    else {
      this.flare.position.set(0, asset.height * 0.7, 0.1);
      this.scaleG.add(this.flare);
    }
    this.owned.push(this.shadow.material, this.ring.material, this.flare.material);
    if (opts.boss) {
      this.aura = bossAura(asset.height, asset.baseR);
      this.scaleG.add(this.aura.sprite, this.aura.ground);
      this.owned.push(this.aura.sprite.material, this.aura.ground.material);
    }
    if (opts.look) this.dress(opts.look);
  }

  /** The figure's own copies of its materials (`tone`: its tint), with the rig's effects. */
  private dyeModel(tone: THREE.Color | null) {
    const { quality, boss } = this.opts;
    this.model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (tone) m.color.multiply(tone);
      if (quality === 'low') m.normalMap = null;
      if (boss) m.emissiveIntensity *= 1.35;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.takeOver(mesh, m);
    });
  }

  /** Puts the rig's effects on a material of this figure's own, and the material on its mesh. */
  private takeOver(mesh: THREE.Mesh, m: THREE.MeshStandardMaterial) {
    patchRig(m, this.U);
    mesh.material = m;
    this.mats.push(m);
    this.meshes.push(mesh);
  }

  /**
   * A posed figure leaves its rest-pose bounds (and the packed positions are not in tiles), so each mesh
   * is culled by one generous sphere round the whole figure, given in the mesh's own space: off-screen
   * figures are neither skinned nor drawn.
   */
  private boundMeshes() {
    this.root.updateMatrixWorld(true);
    const reach = Math.max(this.height * 1.1, this.asset.baseR * 2.4);
    for (const mesh of this.meshes) {
      const toMesh = new THREE.Matrix4().copy(mesh.matrixWorld).invert().multiply(this.root.matrixWorld);
      (mesh as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), reach).applyMatrix4(toMesh);
    }
  }

  /**
   * A variant's look (only variants and the captive have one): its colour, size, rim and gear. The gear takes the
   * figure's own shader (hit flash, rim, ash dissolve) on copies of its materials.
   */
  private dress(look: FigureLook) {
    const tint = new THREE.Color(look.tint);
    for (const m of this.mats) m.color.multiply(tint);
    this.scaleG.scale.multiplyScalar(look.scale);
    this.height *= look.scale;
    this.U.uHeight.value *= look.scale;
    this.U.uSideR.value *= look.scale;
    if (look.rim) {
      this.baseRim.add(TINT.set(look.rim).multiplyScalar(0.18));
      this.U.uRim.value.copy(this.baseRim);
    }
    if (!look.gear) return;
    this.root.updateMatrixWorld(true);
    const toFigure = this.scaleG.matrixWorld.clone().invert();
    const joint = new THREE.Vector3();
    for (const g of look.gear(this.opts.quality)) {
      const bone = this.model.getObjectByName(g.bone);
      if (!bone) continue;
      // where the gear sits in the figure's space, then the same in the bone's own space
      bone.getWorldPosition(joint).applyMatrix4(toFigure);
      const [rx, ry, rz] = g.rot ?? [0, 0, 0];
      const inFigure = new THREE.Matrix4().compose(
        joint.clone().add(new THREE.Vector3(...g.at)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      const boneInFigure = toFigure.clone().multiply(bone.matrixWorld);
      g.object.matrixAutoUpdate = false;
      g.object.matrix.copy(boneInFigure.invert().multiply(inFigure));
      g.object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // castShadow stays as instance() set it (a glowing part casts none)
        this.takeOver(mesh, (mesh.material as THREE.MeshStandardMaterial).clone());
      });
      bone.add(g.object);
    }
  }

  setReducedMotion(v: boolean) {
    this.opts = { ...this.opts, reducedMotion: v };
  }

  setGuard(on: boolean) {
    this.onGuard = on;
    if (!on || this.stance) return;
    // the blow's own wind-up, held (a copy of the clip: the blow itself plays over it)
    const clip = this.asset.clips.attack.clone();
    this.stance = this.mixer.clipAction(clip);
    this.stance.time = clip.duration * this.beat('attack') * WIND_UP;
    this.stance.timeScale = 0;
    this.stance.play();
  }

  setDown(down: boolean) {
    if (this.dead || this.down === down) return;
    this.down = down;
    this.fall?.fadeOut(0.45);
    this.fall = null;
    if (!down) return;
    this.shot?.stop();
    this.shot = this.anim = null;
    this.moving = false;
    this.fall = this.mixer.clipAction(this.asset.clips.death);
    this.fall.reset();
    this.fall.setLoop(THREE.LoopOnce, 1);
    this.fall.clampWhenFinished = true;
    this.fall.play();
  }

  sit(): number {
    this.shot?.fadeOut(0.3);
    this.shot = this.anim = null;
    this.moving = this.onGuard = false;
    this.seated ??= new Seated(this.model, this.bodyH);
    return SIT_SECONDS;
  }

  play(anim: RigAnim): number {
    if (this.dead || this.seated || (this.down && anim !== 'death')) return 0;
    if (this.down) {
      // already on the ground: only the ash is left
      this.dead = true;
      this.anim = 'death';
      this.animT = this.animDur = 0.01;
      return DISSOLVE;
    }
    const clip = this.asset.clips[anim];
    let dur = clip.duration;
    if (this.opts.reducedMotion && anim === 'cheer') dur *= 0.75;
    this.shot?.stop();
    const a = this.mixer.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = anim === 'death';
    a.timeScale = clip.duration / dur;
    a.play();
    this.shot = a;
    this.anim = anim;
    this.animT = 0;
    this.animDur = dur;
    if (anim === 'hit') {
      this.flash = 1;
      this.flashCol.setRGB(1.25, 0.1, 0.05);
    }
    if (anim === 'death') {
      this.dead = true;
      this.moving = false;
      return dur + DISSOLVE;
    }
    return dur;
  }

  beat(anim: RigAnim): number {
    return this.asset.beats[anim] ?? STRIKE_AT;
  }

  knock(x: number, z: number) {
    if (this.opts.reducedMotion) return;
    // the spring in slide() peaks a little past a third of a pace per unit of speed
    this.pushV.set(x, z).multiplyScalar(26);
  }

  /** The figure off its tile's centre: driving into its own blow, or pushed by another's. */
  private slide(dt: number) {
    const p = this.scaleG.position;
    if (this.opts.reducedMotion) {
      this.push.set(0, 0);
      this.pushV.set(0, 0);
      p.set(0, 0, 0);
      return;
    }
    if (this.pushV.lengthSq() + this.push.lengthSq() > 1e-7) {
      // a stiff, well damped spring back to the centre, in short steps so a slow frame stays stable
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        this.pushV.addScaledVector(this.push, -140 * h).multiplyScalar(Math.max(0, 1 - 17 * h));
        this.push.addScaledVector(this.pushV, h);
      }
    }
    const a = this.root.rotation.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const drive = this.anim === 'attack' ? LUNGE * lungeAt(this.animT / this.animDur, this.beat('attack')) : 0;
    p.set(c * this.push.x - s * this.push.y, 0, s * this.push.x + c * this.push.y + drive);
  }

  setStageLight(fill: number, rim: THREE.ColorRepresentation, rimAmount: number) {
    this.U.uFill.value = fill;
    this.U.uStage.value.set(rim).multiplyScalar(rimAmount);
  }

  setSide(side: 'friend' | 'foe', color: THREE.ColorRepresentation) {
    this.U.uSide.value.set(color).multiplyScalar(side === 'foe' ? 0.75 : 0.6);
    this.U.uNotch.value = side === 'foe' ? 1 : 0;
  }

  setTint(color: THREE.ColorRepresentation | null, amount = 1) {
    const u = this.U.uRim.value.copy(this.baseRim);
    if (color !== null && amount > 0) u.add(TINT.set(color).multiplyScalar(amount));
  }

  pulse(color: THREE.ColorRepresentation, strength = 1) {
    if (this.dead) return;
    this.flash = 1;
    this.flashCol.set(color).multiplyScalar(strength);
  }

  setMoving(moving: boolean) {
    if (!this.dead) this.moving = moving;
  }

  setHighlight(mode: 0 | 1 | 2) {
    this.highlight = mode;
    this.ring.visible = mode !== 0 && !this.dead;
    const u = this.ring.material.uniforms;
    if (mode === 1) {
      (u.uColor.value as THREE.Color).set('#ffc864').multiplyScalar(1.3);
      u.uDash.value = 0;
    } else if (mode === 2) {
      (u.uColor.value as THREE.Color).set('#ff3b2a').multiplyScalar(1.4);
      u.uDash.value = 1;
    }
  }

  update(dt: number, time: number) {
    const reduced = !!this.opts.reducedMotion;
    const ph = this.seedPhase;
    dt = Math.min(dt, 0.1);

    const t01 = this.advance(dt);
    this.blendClips(dt, reduced);

    this.flash = Math.max(0, this.flash - dt / 0.3);
    const f = this.flash * this.flash;
    this.U.uFlash.value.copy(this.flashCol).multiplyScalar(f);

    let glow = 1;
    let flareAmt = 0;
    if (this.anim === 'cast') {
      const k = Math.sin(clamp01(t01) * Math.PI);
      glow += k * 1.6;
      flareAmt = k;
    }
    if (this.opts.boss && !reduced) glow *= 1 + Math.sin(time * 2.1 + ph) * 0.12;
    this.U.uGlow.value = glow;
    this.flare.visible = flareAmt > 0.01;
    if (this.flare.visible) {
      this.flare.material.opacity = flareAmt;
      this.flare.scale.setScalar((0.09 + flareAmt * 0.13) * (reduced ? 1 : 1 + Math.sin(time * 30) * 0.05));
    }

    if (this.highlight) {
      const u = this.ring.material.uniforms;
      u.uTime.value = reduced ? 0 : time;
      u.uAmt.value = this.highlight === 2 && !reduced ? 0.75 + Math.sin(time * 6) * 0.35 : this.highlight === 1 && !reduced ? 0.9 + Math.sin(time * 2) * 0.1 : 0.9;
    }

    if (this.aura) {
      const p = reduced ? 0 : Math.sin(time * 1.7 + ph);
      this.aura.sprite.material.opacity = AURA_OPACITY * (1 + p * 0.25) * (1 - this.U.uDissolve.value);
      this.aura.ground.material.opacity = AURA_OPACITY * (1 + p * 0.2) * (1 - this.U.uDissolve.value);
    }

    if (this.dead && this.anim === 'death') this.burnAway(dt);
    this.slide(dt);
    this.scaleG.getWorldPosition(this.U.uOrigin.value);
  }

  /** Moves the one-shot clip on and returns how far it is, 0 to 1 (more while dead: the ash follows the fall). */
  private advance(dt: number): number {
    if (!this.anim) return 0;
    this.animT += dt;
    const t01 = this.animT / this.animDur;
    if (this.anim === 'death' || t01 < 1) return t01;
    this.anim = null;
    return 0;
  }

  /** Idle under everything, the walk blended in while moving, the one-shot on top. */
  private blendClips(dt: number, reduced: boolean) {
    const target = this.moving ? 1 : 0;
    this.walkW += (target - this.walkW) * Math.min(1, dt * 8);
    if (this.walkW < 0.001) this.walkW = 0;
    this.idle.setEffectiveWeight(reduced || this.dead || this.down ? 0 : 1 - this.walkW * 0.6);
    this.walk.setEffectiveWeight(this.walkW);
    this.walk.timeScale = 0.4 + 0.6 * this.walkW;
    if (this.stance) {
      this.stanceW += ((this.onGuard && !this.anim && !this.moving && !this.down && !this.dead ? 1 : 0) - this.stanceW) * Math.min(1, dt * 8);
      this.stance.setEffectiveWeight(this.stanceW);
    }
    this.seated?.lift();
    this.mixer.update(dt);
    this.seated?.lay(dt);
  }

  /** Once the death clip has played, the figure turns to ash and is gone. */
  private burnAway(dt: number) {
    const past = this.animT - this.animDur;
    if (past <= 0) return;
    const d = clamp01(past / DISSOLVE);
    this.ash ??= this.startAsh();
    this.U.uDissolve.value = Math.max(0.001, d);
    this.shadow.material.opacity = SHADOW_OPACITY * (1 - d);
    this.ash.update(dt, d);
    if (d >= 1) {
      this.root.visible = false;
      this.anim = null;
    }
  }

  private startAsh(): RisingAsh {
    this.ring.visible = false;
    for (const m of this.meshes) m.castShadow = false;
    const ash = new RisingAsh(this.opts.quality === 'low' ? ASH_COUNT / 2 : ASH_COUNT, this.bodyH, this.opts.seed + 99);
    this.scaleG.add(ash.points);
    this.owned.push(ash);
    return ash;
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    // the geometry and textures belong to the shared model: only this figure's own things go
    this.model.traverse((o) => {
      const sk = (o as THREE.SkinnedMesh).skeleton;
      if (sk) sk.dispose();
    });
    this.mats.forEach((m) => m.dispose());
    this.mats.length = 0;
    this.owned.forEach((o) => o.dispose());
    this.owned.length = 0;
  }
}

/** A figure from its loaded model. Call preloadFigures() first (it throws for a figure not loaded). */
export function createGltfRig(id: string, opts: RigOptions, style: FigureStyle): Rig {
  const rig = new GltfRig(figureAsset(id), opts, style);
  rig.update(0, 0);
  return rig;
}
