// The sun (or moon) and sky over a land's map: they change with the hour and the weather, and the
// sun's shadows follow the view.

import * as THREE from 'three';
import type { Weather } from '../../content/world/weather';
import type { Quality } from '../types';
import { easeLight, type Skylight } from './hours';
import type { LandRecipe } from './recipe';

/** The seconds the light takes from one hour or weather to the next. */
const DAWN = 2;

export interface Sun {
  readonly light: THREE.DirectionalLight;
  /** Whether the light is still on its way to its hour and weather. */
  readonly changing: boolean;
  /** An hour and a weather: slowly there, or `atOnce`. */
  set(watch: number, weather: Weather, atOnce: boolean): void;
  /** The light a little further on its way. */
  ease(dt: number, atOnce: boolean): void;
  /** Turns it, and its shadows, to the middle of the view (`d`: the camera's distance). */
  aim(eye: { x: number; z: number; d: number }, aspect: number): void;
}

export function createSun(scene: THREE.Scene, recipe: LandRecipe, u: Skylight, quality: Quality, shadows: boolean): Sun {
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  const sky = new THREE.HemisphereLight(0xffffff, 0x554433, 1);
  sun.castShadow = shadows;
  sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, sky);
  const room = (scene.background = new THREE.Color());
  let watch = 1;
  let weather: Weather = 'clear';
  /** Below 0: not lit yet; above: the seconds it still changes. */
  let shade = -1;
  const from = new THREE.Vector3();
  return {
    light: sun,
    get changing() {
      return shade !== 0;
    },
    set(w, sort, atOnce) {
      if (w === watch && sort === weather && shade >= 0) return;
      [watch, weather] = [w, sort];
      shade = atOnce ? -1 : DAWN;
    },
    ease(dt, atOnce) {
      // by time, not by frame, and the last of it at once: the light ends where the hour and the weather want it
      shade = atOnce ? 0 : Math.max(0, shade - dt);
      easeLight(recipe, u, sun, sky, room, from, watch, weather, shade ? 1 - Math.exp(-dt * 3) : 1);
    },
    aim({ x, z, d }, aspect) {
      // the shadows cover what is in view
      const half = Math.min(11, d * 0.72 * Math.max(1, aspect * 0.62));
      const s = sun.shadow.camera;
      [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-half, half, half, -half, 0.5, 40];
      s.updateProjectionMatrix();
      sun.target.position.set(x, 0, z - d * 0.08);
      sun.position.copy(from).multiplyScalar(1.7).add(sun.target.position);
      u.uEye.value.set(x, z - d * 0.08, d);
      // (the sun's own view is made when the shadows are drawn: here it is wanted before)
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
    },
  };
}
