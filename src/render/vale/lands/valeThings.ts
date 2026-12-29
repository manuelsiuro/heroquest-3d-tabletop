// What stands on Harrow Vale's map, and where: the places, each with its own small scene, and fallen
// Varnhold between them, its houses along its streets, its squares, its yards gone to weeds.

import * as THREE from 'three';
import { PLACES, type PlaceId } from '../../../content/world/places';
import type { SceneryKind } from '../../../engine/types';
import { rng, smoothstep } from '../../../lib/math';
import { plain } from '../../geometry';
import type { DeadKind } from '../../models/deadHouses';
import { lumpy } from '../../models/nature';
import type { RuinKind } from '../../models/ruins';
import type { Land, Pt } from '../land';
import type { LandmarkKind } from '../landmarks';
import type { WonderStage } from '../recipe';
import type { Put, Scenery } from '../scenery';
import { onGround } from '../stage';
import { cityAt, CLEFT, SQUARES, streets, weedsAt } from './valeLand';

/** What stands at each place. */
function placeThings({ put, fire: light, glow, land: { roadLine } }: Scenery) {
  const at = (p: PlaceId, dx: number, dy: number): Pt => [PLACES[p].x + dx, PLACES[p].y + dy];
  const V = (kind: SceneryKind | RuinKind | LandmarkKind, dx: number, dy: number, o?: Parameters<Put>[3]) => put(kind, ...at('alderwick', dx, dy), o);
  V('chapel', -0.4, -4, { w: 4, h: 4 });
  V('inn', -4, -0.9, { w: 5, h: 3, turn: 0.5 });
  V('smithy', 3.9, -1.6, { w: 4, h: 3, turn: -0.6 });
  const homes: Array<[number, number, number]> = [[-4.2, -4.6, 0.5], [3.4, -5, -0.35], [-5, 2.7, 1.2], [5.2, 2, -1.3], [2.8, 4.8, 2.9], [-2.2, 5, 3.4], [6.9, -6.7, -0.7], [-8.2, -2, 0.9]];
  homes.forEach(([dx, dy, turn]) => V('cottage', dx, dy, { w: 3, h: 3, turn }));
  V('cart', 1.7, 2.6, { turn: 0.7 });
  // what the company had built: the palisade (open where the roads come in, and to the north, where the river is wall enough), and the lamps by the inn's new roof
  const roads = (['mill', 'oak', 'barrow'] as const).flatMap((p) => roadLine('alderwick', p));
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    if (Math.sin(a) < -0.5) continue;
    const [x, y] = at('alderwick', Math.cos(a) * 10.4, Math.sin(a) * 8.6 - 0.8);
    if (roads.some(([rx, ry]) => Math.hypot(rx - x, ry - y) < 1.7)) continue;
    put('palisade', x, y, { w: 2.4, scale: 0.95, turn: -Math.atan2(Math.cos(a) * 8.6, -Math.sin(a) * 10.4), when: '+built:palisade' });
  }
  for (const s of [-1, 1]) {
    V('lamp', -4 + s * 1.9, 0.9, { when: '+built:roof' });
    V('lampFire', -4 + s * 1.9, 0.9, { when: '+built:roof' });
  }
  // the mill, between its road and the river, and its wheel over the water
  put('inn', ...at('mill', 0.3, 2.5), { w: 4, h: 3, turn: 0.1 });
  put('millwheel', ...at('mill', 0.6, 4.35), { scale: 1.3, turn: Math.PI / 2 + 0.1 });
  put('cart', ...at('mill', -1.7, -0.9), { turn: 2 });
  put('stores', ...at('mill', 1.9, -0.9), { turn: 0.4 });
  put('noose', ...at('oak', 0.75, -1.25), { scale: 1.05, turn: -0.15 });
  put('den', ...at('thornwood', 0.2, -2.3), { scale: 1.15, turn: 0.1 });
  for (const [dx, dy] of [[-2, -1.6], [1.6, -2], [0.2, -3.2]]) put('kiln', ...at('burners', dx, dy), { w: 2, h: 2, scale: 1.7 });
  put('cottage', ...at('burners', -3.4, 0.8), { w: 3, h: 3, turn: 1.1 });
  put('chapel', ...at('shrine', 1.7, -1.5), { w: 4, h: 4, scale: 0.75, turn: -0.4 });
  put('cairn', ...at('shrine', -1.5, -1), { scale: 1.8 });
  put('pennants', ...at('shrine', -0.6, -2.4), { scale: 1.25, turn: 0.25 });
  put('offerings', ...at('shrine', 1.1, -0.35), {});
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 9) * Math.PI * 2;
    put('menhir', ...at('sisters', Math.cos(a) * 2.6, Math.sin(a) * 2.6), { scale: 1.9, turn: a });
  }
  // the ring sings until it is stilled; with its heartstone back it shines a little
  glow(...at('sisters', 0, 0), { color: '#7a5cff', size: 0.6, up: 0.12, day: 0.1, when: '-won:sisters' });
  glow(...at('sisters', 0, 0), { color: '#9fd4ff', size: 0.45, up: 0.1, day: 0.06, when: '+stone:given' });
  glow(...at('barrow', 0, -1.2), { color: '#6dff9a', size: 0.3, up: 0.08, day: 0.35, when: '-won:barrow' });
  for (const s of [-1, 1]) put('menhir', ...at('barrow', s * 0.62, -1.35), { scale: 1, turn: s });
  put('tent', ...at('pass', 2, -1.6), { w: 2, h: 2, scale: 1.6, turn: -0.5 });
  put('tent', ...at('pass', -2, -1.8), { w: 2, h: 2, scale: 1.3, turn: 0.7 });
  // the ogre's bar across the pass
  put('palisade', ...at('pass', 1.35, 0.75), { w: 3.4, scale: 1.15, turn: 0.95, when: '-won:pass' });
  put('banner', ...at('pass', 0.5, -1), { scale: 1.25, turn: 0.2, when: '-won:pass' });
  for (const s of [-1, 1]) put('banner', ...at('crown', s * 1.35, -1.1), { scale: 1.35, turn: s * 0.2, when: '-won:crown' });
  put('beacon', ...at('crown', 0, -1.7), { w: 2, h: 2, scale: 2.1 });
  light(...at('crown', 0, -1.7), { size: 1, up: 0.46, when: '+won:crown' });
  for (const s of [-1, 1]) put('menhir', ...at('crown', s * 2.4, -0.6), { scale: 1.7, turn: s });

  // ---- Lastlight: tents and wagons drawn up round a fire that is never let go out
  const L = (kind: SceneryKind | RuinKind | LandmarkKind, dx: number, dy: number, o?: Parameters<Put>[3]) => put(kind, ...at('lastlight', dx, dy), o);
  L('pyre', 0, -2.2, { scale: 0.95 });
  light(...at('lastlight', 0, -2.2), { size: 0.85, up: 0.07 });
  const tents: Array<[number, number, number, number]> = [[-1.5, -4.6, 0.3, 1.5], [1.3, -4.7, -0.25, 1.6], [-4.1, -1.2, 1.3, 1.4], [3.9, -1.5, -1.3, 1.5], [-2.7, 2.1, 2.4, 1.3], [-4.6, 0.9, 1.7, 1.2], [0.6, 3.2, 3.2, 1.35]];
  // (the camp grows with those who come out of the city)
  const TENT = '-built:houses';
  const OUT = [TENT, TENT, TENT, '+won:lanterns', '+won:bellfield', '+won:cartographer', '+won:cinders'];
  tents.forEach(([dx, dy, turn, scale], i) => L('tent', dx, dy, { w: 2, h: 2, scale, turn, when: OUT[i] }));
  // the company paid for real houses, and for a stone with the names of those who did not come out
  tents.slice(0, 3).forEach(([dx, dy, turn]) => put('cottage', ...at('lastlight', dx, dy), { w: 3, h: 3, scale: 0.85, turn, when: '+built:houses' }));
  L('menhir', 1.9, -2.9, { scale: 1.9, turn: 0.3, when: '+built:names' });
  L('offerings', 1.9, -2.2, { when: '+built:names' });
  L('awning', 2.7, 1.5, { w: 2.2, h: 1.4, scale: 1.25, turn: -2.5 });
  L('cart', 4.6, 1.2, { scale: 1.5, turn: 1.2 });
  L('cart', -3.2, -3.4, { scale: 1.4, turn: -0.5 });
  L('stores', 1.7, -1.1, { scale: 1.1, turn: -0.6 });
  L('stores', -2.4, 0.4, { scale: 1.1, turn: 1.9 });
  L('banner', -1.1, -2.8, { scale: 1.5, turn: 0.25 });
  for (const a of [-2.05, -1.57, -1.1, -0.35, 0.05, 0.6, 1, 1.75, 2.15, 2.6, 3.05]) L('palisade', Math.cos(a) * 5.7, Math.sin(a) * 4.6 - 1.1, { w: 2.4, scale: 0.95, turn: -Math.atan2(Math.cos(a) * 4.6, -Math.sin(a) * 5.7) });
  light(...at('pass', 0.3, -2.6), { size: 0.28, up: 0.01 });
  put('campfire', ...at('pass', 0.3, -2.6), {});

  // ---- off the main roads
  put('stilts', ...at('weir', -1.9, -1.7), { scale: 1.2, turn: 0.35 });
  put('stakes', ...at('weir', -3.6, -2.9), { scale: 1, turn: 1.1 });
  put('boat', ...at('weir', 0.7, -2.2), { scale: 1.1, turn: -0.5 });
  put('hermitage', ...at('hermit', -0.3, -2.1), { scale: 1.05 });
  put('wyrm', ...at('bones', 0.4, -2.3), { scale: 1.3, turn: -0.12 });
  put('offerings', ...at('bones', -3.6, -0.9), { scale: 1.2 });
  // the hut of those who carried their bed out of Varnhold
  const [hx, hy] = roadLine('oak', 'sisters')[36];
  put('cottage', hx + 0.6, hy - 1.9, { w: 3, h: 3, scale: 0.85, turn: 0.15, when: '+road:family' });

  // the milestones all the way to Varnhold, lit by the boy who kept his book
  const LIT = '+won:throne +book:kept';
  for (const [a, b] of [['alderwick', 'oak'], ['oak', 'sisters'], ['sisters', 'ashgate']] as const) {
    const line = roadLine(a, b);
    for (let n = 10; n < line.length - 6; n += 13) {
      const [x, y] = line[n];
      const turn = Math.atan2(line[n + 1][1] - y, line[n + 1][0] - x);
      const [px, py] = [x + Math.sin(turn) * 0.75, y - Math.cos(turn) * 0.75];
      put('lamp', px, py, { scale: 0.8, when: LIT });
      put('lampFire', px, py, { scale: 0.8, when: LIT });
    }
  }

  // ---- Varnhold
  light(...at('ashgate', 0.9, -2.2), { size: 0.55, up: 0.52, when: '+lit:ashgate' });
  put('tower', ...at('ashgate', 0.9, -2.2), { scale: 1.25 });
  for (const [dx, dy, turn] of [[3.1, -2.6, -0.2], [-1.6, -2.5, 0.12]]) put('wall', ...at('ashgate', dx, dy), { turn });
  put('crypt', ...at('lanterns', 0, -2.4), { scale: 1.1 });
  for (const s of [-1, 1]) {
    put('lamp', ...at('lanterns', s * 1.5, -1.3), { scale: 1.3 });
    put('lampFire', ...at('lanterns', s * 1.5, -1.3), { scale: 1.3, when: '-won:lanterns' });
  }
  put('shell', ...at('bellfield', 1.5, -2.9), { w: 4, h: 3, scale: 1.25, turn: 0.15 });
  put('bell', ...at('bellfield', 4.5, -2.2), { scale: 1.2, turn: -0.3 });
  for (let i = 0; i < 11; i++) put('grave', ...at('bellfield', 1.7 + (i % 4) * 0.8, 1.7 + Math.floor(i / 4) * 1.1), { turn: Math.sin(i * 5) * 0.3 });
  put('pithead', ...at('cartographer', 0.3, -2.4), { scale: 1.3, turn: 0.3 });
  put('tent', ...at('cartographer', -2, -1.2), { w: 2, h: 2, scale: 1.4, turn: 0.8, when: '-won:cartographer' });
  put('cart', ...at('cartographer', 2.2, -1), { turn: 0.4 });
  put('forge', ...at('cinders', 0, -2.9), { scale: 1.25 });
  put('forgeFire', ...at('cinders', 0, -2.9), { scale: 1.25, when: '-won:cinders' });
  for (const [dx, dy, turn] of [[-1.4, 3.6, 0.4], [1.6, 4.6, -0.7], [3.8, 5.2, 1.2], [0.6, 7.2, 0.1], [3.2, 7.6, 2], [-0.8, 5.8, 1.5]]) put('drowned', ...at('sunken', dx, dy), { turn, scale: 1.1 });
  put('archive', ...at('archive', 0, -2.7), { scale: 1.2 });
  put('hall', ...at('fallinghall', 0, -3), { scale: 1.3, when: '-won:fallinghall' });
  put('rubble', ...at('fallinghall', 0, -3), { scale: 1.3, when: '+won:fallinghall' });
  put('citadel', ...at('throne', 0, -3.6), { scale: 1.5 });
  put('citadelFire', ...at('throne', 0, -3.6), { scale: 1.5, when: '-won:throne' });
}

/** The dead city: houses in rows along every street, yards behind them, its two squares, the camps of those who hide there, and what is left of its wall on the side of the vale. Tells what else stands in the way of trees. */
function cityThings({ put, fire: light, land }: Scenery): (x: number, y: number) => boolean {
  const r = rng(909);
  const taken: Array<{ x: number; y: number; r: number }> = SQUARES.map((q) => ({ ...q }));
  const near = (x: number, y: number, room: number) => taken.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + room);
  const open = (x: number, y: number) => land.place(x, y) > 2.9 && land.river(x, y) > 1.2 && land.cleft(x, y) > 1.9;
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];

  const [market, king] = SQUARES;
  put('fountain', market.x, market.y, { scale: 1.15 });
  for (const [dx, dy, turn] of [[-2.9, -1.9, 0.9], [2.8, 2, -2.3]]) {
    put('arcade', market.x + dx, market.y + dy, { w: 4, turn, scale: 1.1 });
    taken.push({ x: market.x + dx, y: market.y + dy, r: 1.4 });
  }
  put('statue', king.x, king.y, { scale: 1.1, turn: -0.4 });

  // the houses, shoulder to shoulder along the streets, their fronts to them
  for (const line of streets(land)) {
    for (const side of [-1, 1]) {
      let walked = r() * 2;
      for (let n = 2; n < line.length - 2; n++) {
        const [x, y] = line[n];
        const [ax, ay] = line[n - 2];
        const [bx, by] = line[n + 2];
        walked -= Math.hypot(x - line[n - 1][0], y - line[n - 1][1]);
        if (walked > 0) continue;
        const kind: DeadKind = pick(['shell', 'shell', 'gabled', 'gabled', 'halfroof', 'halfroof', 'burnt', 'corner', 'corner', 'terrace', 'terrace', 'stump', 'garden']);
        const w = kind === 'terrace' ? 4.6 : kind === 'corner' ? 3.6 : 3 + r() * 0.6;
        const scale = 0.72 + r() * 0.16;
        const wide = w * 0.85 * scale;
        const len = Math.hypot(bx - ax, by - ay) || 1;
        const [nx, ny] = [(-(by - ay) / len) * side, ((bx - ax) / len) * side];
        const back = 0.62 + 1.24 * scale + r() * 0.2;
        const [px, py] = [x + nx * back, y + ny * back];
        // (its middle and both its ends must stand clear of every street)
        const [tx, ty] = [(bx - ax) / len, (by - ay) / len];
        const clear = [-0.42, 0, 0.42].every((k) => land.road(px + tx * wide * k, py + ty * wide * k) > back * 0.66);
        if (!clear || cityAt(px, py) < 0.45 || !open(px, py) || near(px, py, wide * 0.4)) continue;
        walked = wide + (r() < 0.2 ? 1.4 : 0.12);
        if (r() < 0.07) continue;
        put(kind, px, py, { w, h: 3, scale, turn: Math.atan2(-nx, -ny) + (r() - 0.5) * 0.1 });
        taken.push({ x: px, y: py, r: wide * 0.44 });
      }
    }
  }
  // behind them, where there is room: yards, sheds, a tower's stump
  for (let tries = 0; tries < 1100; tries++) {
    const [x, y] = [92 + r() * 42, 25 + r() * 41];
    if (cityAt(x, y) < 0.5 || land.road(x, y) < 1.8 || !open(x, y) || near(x, y, 0.95)) continue;
    const kind: DeadKind = pick(['garden', 'garden', 'burnt', 'shell', 'stump', 'arcade']);
    put(kind, x, y, { w: 3, h: 3, scale: 0.6 + r() * 0.15, turn: r() * 6.3 });
    taken.push({ x, y, r: 1.15 });
  }
  // two gateways over its streets
  for (const [x, y, turn] of [[98.25, 47.4, 0.05], [118.5, 43.6, 0.05]]) put('arch', x, y, { scale: 0.8, turn });
  // somebody hides there still: small fires, seen at night
  for (const [x, y] of [[101.6, 46.6], [115.2, 41.2], [109.2, 55.2], [122.3, 42.6]]) {
    put('campfire', x, y);
    light(x, y, { size: 0.2, up: 0.01 });
  }
  for (let y = 33; y < 57; y += 1.75) {
    const x = 92.4 - Math.sin(((y - 33) / 24) * Math.PI) * 1.6;
    if (r() < 0.8 && open(x, y) && land.road(x, y) > 1.1) put('wall', x, y, { turn: Math.PI / 2 + (r() - 0.5) * 0.15 });
  }
  return (x, y) => near(x, y, 0.1);
}

/** 0..1: how likely a bush or a young tree stands in the city's open ground. */
export const wildYard = (land: Land, x: number, y: number) => cityAt(x, y) * weedsAt(x, y) * smoothstep(1, 1.8, land.road(x, y)) * smoothstep(2, 3.4, land.place(x, y)) * smoothstep(1, 2.4, land.cleft(x, y)) * smoothstep(1, 1.6, land.river(x, y));

/** Rope bridges over the miners' cleft. */
function hangBridges({ land, add }: Scenery) {
  const tmp = new THREE.Object3D();
  for (const n of [10, 21, 32]) {
    const [x, y] = CLEFT[n];
    const side = (dy: number) => onGround(land, x, y + dy, 0.03);
    const [a, b] = [side(-1.35), side(1.35)];
    tmp.position.copy(a).lerp(b, 0.5);
    tmp.scale.setScalar(1);
    tmp.lookAt(b);
    tmp.updateMatrix();
    const len = a.distanceTo(b);
    const deck = [new THREE.BoxGeometry(0.09, 0.015, len), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.012, 0.012, len).translate(s * 0.05, 0.07, 0)), ...[-1, 1].flatMap((s) => [-1, 1].map((e) => new THREE.BoxGeometry(0.02, 0.14, 0.02).translate(s * 0.05, 0.03, (e * len) / 2)))];
    for (const g of deck) add('timber', plain(g, tmp.matrix));
  }
}

/** The thane's mound, green, with a dark door. */
export function raiseMound({ land, mesh, own }: WonderStage) {
  const { x, y } = PLACES.barrow;
  const mound = mesh(lumpy(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 9).scale(1.15, 0.62, 1), own(new THREE.MeshStandardMaterial({ color: '#6d7c3c', roughness: 1 })), true);
  mound.position.copy(onGround(land, x, y - 3.2, -0.03));
  const door = mesh(new THREE.BoxGeometry(0.16, 0.15, 0.1), own(new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 1 })));
  door.position.copy(onGround(land, x, y - 1.35, 0.06));
}

export function furnishVale(on: Scenery) {
  placeThings(on);
  const builtUp = cityThings(on);
  hangBridges(on);
  return builtUp;
}
