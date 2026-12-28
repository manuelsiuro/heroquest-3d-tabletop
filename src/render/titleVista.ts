// What stands behind the title: night over dead Varnhold, one window lit in the citadel, and the
// company on the ledge across the gulf. (The hall of the other menu stages: titleHall.ts.)
import * as THREE from 'three';
import { addDrift } from './titleAtmosphere';
import { addCauseway, addCity, addCrows, addMist } from './titleCity';
import type { TitleFires } from './titleFires';
import type { TitleKit } from './titleKit';
import { addLedge, type TitleLedge } from './titleLedge';
import { addMountains, addSky } from './titleSky';

export function addVista(kit: TitleKit, fires: TitleFires, scaleU: { value: number }, reducedMotion: boolean): TitleLedge {
  addSky(kit);
  addMountains(kit);
  addCity(kit, fires.glowTex);
  addCauseway(kit, fires.glowTex);
  addMist(kit);
  addCrows(kit);
  const ledge = addLedge(kit, fires, reducedMotion);
  // sparks from the fire, and the ash that has not stopped falling for forty years
  addDrift(kit, scaleU, [
    { kind: 'ember', count: 46, min: new THREE.Vector3(4.7, 0.5, 3.3), size: new THREE.Vector3(0.9, 4.6, 0.8), speed: 0.9, pt: 0.05, seed: 20 },
    { kind: 'ash', count: 300, min: new THREE.Vector3(-14, -2, -12), size: new THREE.Vector3(40, 15, 22), speed: 0.4, pt: 0.06, seed: 41 },
  ]);
  return ledge;
}
