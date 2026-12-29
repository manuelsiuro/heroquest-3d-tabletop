// The light over a land's map: where the sun or the moon stands at each watch and what it colours (the
// recipe's `hours`), and what the day's weather makes of it. Its values are shared uniforms, so that the land, the
// water, the clouds and everything alive take the same light (ground.ts, clouds.ts, life.ts).

import * as THREE from 'three';
import type { Weather } from '../../content/world/weather';
import type { LandRecipe } from './recipe';

export interface Hour {
  key: string;
  keyI: number;
  sky: string;
  ground: string;
  hemi: number;
  /** Where the light comes from. */
  from: [number, number, number];
  /** The table round the map. */
  room: string;
  /** 0..1: lamps, windows and fires show. */
  glow: number;
  /** 0..1: birds fly, carts are on the road. */
  awake: number;
}

export interface Sky {
  sun: number;
  hemi: number;
  grey: number;
  shade: number;
  mist: number;
  rain: number;
  snow: number;
}
/** What each weather takes from the sun and gives to the air; a land may have it another way (`skies`). */
const SKIES: Record<Weather, Sky> = {
  clear: { sun: 1, hemi: 1, grey: 0, shade: 0.3, mist: 0, rain: 0, snow: 0.12 },
  mist: { sun: 0.72, hemi: 1.08, grey: 0.4, shade: 0, mist: 1, rain: 0, snow: 0.12 },
  rain: { sun: 0.42, hemi: 1.02, grey: 0.75, shade: 0.12, mist: 0.3, rain: 1, snow: 0.7 },
  snow: { sun: 0.6, hemi: 1.12, grey: 0.6, shade: 0.12, mist: 0.15, rain: 0, snow: 1 },
};
const GREY = new THREE.Color('#aab4c0');

export interface Skylight {
  uTime: { value: number };
  /** Towards the sun or the moon, and its light on white (already over π, as three's own lights are). */
  uSun: { value: THREE.Vector3 };
  uSunCol: { value: THREE.Color };
  uSkyCol: { value: THREE.Color };
  uGroundCol: { value: THREE.Color };
  uGlow: { value: number };
  uAwake: { value: number };
  /** 0..1 each: shadows of clouds passing, mist in the hollows, rain, snow in the air (and on the slopes). */
  uShade: { value: number };
  uMist: { value: number };
  uRain: { value: number };
  uSnow: { value: number };
  /** 1 at night, and the height of a land's sea (its tide). */
  uNight: { value: number };
  uSea: { value: number };
  /** What the story made of the land (a recipe's `mood`). */
  uMood: { value: THREE.Vector2 };
  /** The middle of the view, and the camera's distance. */
  uEye: { value: THREE.Vector3 };
}

export const skylight = (): Skylight => ({
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uSkyCol: { value: new THREE.Color() },
  uGroundCol: { value: new THREE.Color() },
  uGlow: { value: 0 },
  uAwake: { value: 1 },
  uShade: { value: 0 },
  uMist: { value: 0 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uNight: { value: 0 },
  uSea: { value: 0 },
  uMood: { value: new THREE.Vector2() },
  uEye: { value: new THREE.Vector3() },
});

/** Takes the light, and the tide, a share `k` of the way to a watch and its weather. */
export function easeLight({ hours, skies, sea }: LandRecipe, u: Skylight, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight, room: THREE.Color, from: THREE.Vector3, watch: number, weather: Weather, k: number) {
  const h = hours[watch];
  const w = { ...SKIES[weather], ...skies?.[weather] };
  const c = new THREE.Color();
  const ease = (a: { value: number }, to: number) => (a.value += (to - a.value) * k);
  // grey skies are as bright as the hour is
  const grey = c.copy(GREY).multiplyScalar(watch === 3 ? 0.45 : watch === 2 ? 0.8 : 1).clone();
  sun.color.lerp(c.set(h.key).lerp(grey, w.grey * 0.7), k);
  sun.intensity += (h.keyI * w.sun - sun.intensity) * k;
  sky.color.lerp(c.set(h.sky).lerp(grey, w.grey), k);
  sky.groundColor.lerp(c.set(h.ground), k);
  sky.intensity += (h.hemi * w.hemi - sky.intensity) * k;
  room.lerp(c.set(h.room), k);
  from.lerp(new THREE.Vector3(...h.from), k);
  u.uSun.value.copy(from).normalize();
  u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
  u.uSkyCol.value.copy(sky.color).multiplyScalar(sky.intensity / Math.PI);
  u.uGroundCol.value.copy(sky.groundColor).multiplyScalar(sky.intensity / Math.PI);
  // lamps are lit early under a dark sky
  ease(u.uGlow, Math.max(h.glow, w.rain * 0.4));
  ease(u.uAwake, h.awake * (1 - w.rain * 0.8));
  ease(u.uShade, watch === 3 ? 0 : w.shade);
  // mist lies thickest in the morning and at dusk
  ease(u.uMist, Math.max(w.mist * [1, 0.65, 0.85, 0.7][watch], [0.22, 0, 0, 0.1][watch]));
  ease(u.uRain, w.rain);
  ease(u.uSnow, w.snow);
  ease(u.uNight, watch === 3 ? 1 : 0);
  if (sea) ease(u.uSea, sea.levels[watch]);
}
