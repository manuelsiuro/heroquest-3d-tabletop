// The level map drawn on a canvas that only notes the colours it fills with.
import { afterEach, expect, it, vi } from 'vitest';
import { TERRAIN } from '../src/content/terrain';
import { boardOfState, visibleOf } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { TERRAINS } from '../src/engine/types';
import { drawLevelMap } from '../src/ui/hud/levelPlan';
import { ASHGATE } from './fixtures/quests';

afterEach(() => vi.unstubAllGlobals());

it('gives away no foe that lurks or stands in the dark', () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 });
  const s = createGame(ASHGATE, freshParty(), 1);
  const b = boardOfState(s);
  // the company in one corner of its room, for a tile in sight that no hero stands near
  for (const h of s.heroes) [h.x, h.y] = [s.heroes[0].x, s.heroes[0].y];
  const m = s.monsters[0];
  const foes = () => {
    const fills: unknown[] = [];
    const g: Record<string, unknown> = new Proxy({}, { get: (o: Record<string, unknown>, k: string) => (k === 'fill' ? () => fills.push(o.fillStyle) : (o[k] ?? (() => {}))) });
    drawLevelMap({ style: {}, getContext: () => g } as unknown as HTMLCanvasElement, s, 10, { x: 0, y: 0, w: b.w, h: b.h });
    return fills.filter((c) => c === '#e0482c').length;
  };
  for (const o of s.monsters) o.alive = o === m;
  const vis = visibleOf(s);
  const i = vis.findIndex((v, at) => v === 1 && s.heroes.every((h) => Math.max(Math.abs(h.x - (at % b.w)), Math.abs(h.y - Math.floor(at / b.w))) > TERRAIN.darkSight));
  [m.x, m.y, m.lurking] = [i % b.w, Math.floor(i / b.w), false];
  expect(foes()).toBe(1);
  m.lurking = true;
  expect(foes()).toBe(0);
  m.lurking = false;
  s.terrain[i] = TERRAINS.indexOf('dark') + 1;
  expect(foes()).toBe(0);
});
