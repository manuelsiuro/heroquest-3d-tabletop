// The title backdrop's light: the moon through the cracks, the throne's glow far below, a cold
// spot on each king, and the haze that fills the gate.
import * as THREE from 'three';
import { radialCanvas } from './canvas';
import { ARCH_R, ARCH_SPRING, CEILING, GX, HALL_Y, RAY_DIR, STAIR_END, THRONE_X, THRONE_Z, type TitleKit, WALL_DEPTH } from './titleKit';

/** Adds the scene's lights; what comes back is the throne's, which smoulders at time `t`. */
export function addLights({ scene, q }: TitleKit): { smoulder(t: number): void } {
  const hi = q === 'high';
  scene.add(new THREE.HemisphereLight('#2c2a44', '#120c08', 0.32));
  const moon = new THREE.DirectionalLight('#9db4ff', 0.28);
  moon.position.set(GX, 0, 3).addScaledVector(RAY_DIR, -30);
  moon.target.position.set(GX, 0, 3);
  scene.add(moon, moon.target);
  if (q !== 'low') {
    moon.castShadow = true;
    moon.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    const sc = moon.shadow.camera;
    sc.left = -18;
    sc.right = 18;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 5;
    sc.far = 60;
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
  }
  // a cool rim on the gate from inside, and the sullen throne glow far below
  const throneLight = new THREE.PointLight('#ff4a16', 90, 30, 1.6);
  throneLight.position.set(THRONE_X + 1, HALL_Y + 4, THRONE_Z - 3.5);
  scene.add(throneLight);
  const stairLight = new THREE.PointLight('#ff6a2a', 14, 16, 2);
  stairLight.position.set(GX, HALL_Y * 0.5, STAIR_END * 0.55);
  scene.add(stairLight);
  // cold light from the cracks picking out each king's crown and shoulders
  for (const side of [-1, 1]) {
    const spot = new THREE.SpotLight('#b4c4ff', side < 0 ? 90 : 170, 30, 0.32, 0.7, 1.6);
    spot.position.set(GX + side * 6.2 - 2.5, CEILING - 1, 9);
    spot.target.position.set(GX + side * 6.2, 8.5, 2.6);
    scene.add(spot, spot.target);
  }
  const fill = new THREE.SpotLight('#ffb070', 30, 40, 0.5, 0.8, 1.6);
  fill.position.set(GX + 8, 9, 16);
  fill.target.position.set(GX, 4, 0);
  scene.add(fill, fill.target);
  return {
    smoulder(t) {
      throneLight.intensity = 80 + 18 * Math.sin(t * 0.7) + 6 * Math.sin(t * 2.3);
    },
  };
}

/** The throne's halo (behind it) and a warm haze filling the gate's opening. */
export function addGlows({ scene, own, tex }: TitleKit, glowTex: THREE.Texture) {
  const halo = new THREE.Sprite(
    own(new THREE.SpriteMaterial({ map: glowTex, color: '#ff5a24', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.85 }))
  );
  halo.position.set(THRONE_X + 1, HALL_Y + 4.5, THRONE_Z - 3);
  halo.scale.set(16, 13, 1);
  scene.add(halo);
  const hazeTex = tex(
    radialCanvas([
      [0, 'rgba(255,120,50,0.55)'],
      [0.5, 'rgba(200,70,30,0.2)'],
      [1, 'rgba(120,30,10,0)'],
    ], 128)
  );
  const haze = new THREE.Mesh(
    own(new THREE.PlaneGeometry(ARCH_R * 2.2, ARCH_SPRING + ARCH_R)),
    own(new THREE.MeshBasicMaterial({ map: hazeTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.45 }))
  );
  haze.position.set(GX, (ARCH_SPRING + ARCH_R) / 2 - 1.2, -WALL_DEPTH / 2 - 2);
  scene.add(haze);
}
