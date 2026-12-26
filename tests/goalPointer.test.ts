import { expect, it } from 'vitest';
import { ASHGATE } from '../src/content/quests/ashgate';
import { createGame, freshParty } from '../src/engine/state';
import { activeHero, boardOfState } from '../src/engine/queries';
import { DX, DY } from '../src/engine/types';
import { edgePoint, nextSpot } from '../src/ui/screens/game/goal';

const start = () => createGame(ASHGATE, freshParty(), 1);

it('points to the nearest closed door the company knows', () => {
  const s = start();
  const spot = nextSpot(s)!;
  expect(spot.kind).toBe('way');
  expect(s.explored[spot.y * boardOfState(s).w + spot.x]).toBe(1);
  expect(s.doors.some((d) => !d.open && ((d.x === spot.x && d.y === spot.y) || (d.x + DX[d.d] === spot.x && d.y + DY[d.d] === spot.y)))).toBe(true);
});

it('never tells of a secret door, nor of an exit not seen yet', () => {
  const s = start();
  const [ex, ey] = ASHGATE.exit!;
  const first = nextSpot(s)!;
  for (const d of s.doors) [d.secret, d.found] = [true, false];
  expect(nextSpot(s)).toBeNull();
  for (const d of s.doors) d.found = true;
  expect(nextSpot(s)).toEqual(first);
  s.explored[ey * boardOfState(s).w + ex] = 1;
  expect(nextSpot(s)).toEqual({ x: ex, y: ey, kind: 'goal' });
});

it('keeps quiet in a fight', () => {
  const s = start();
  const h = activeHero(s);
  Object.assign(s.monsters[0], { x: h.x, y: h.y - 1, lurking: false });
  expect(nextSpot(s)).toBeNull();
});

it('stands on the edge of the free view, or nowhere when the spot is in it', () => {
  const box = { left: 0, top: 100, right: 200, bottom: 300 };
  expect(edgePoint({ x: 150, y: 250 }, box)).toBeNull();
  expect(edgePoint({ x: 500, y: 200 }, box)).toEqual({ x: 200, y: 200, angle: 0 });
  const p = edgePoint({ x: 100, y: 900 }, box)!;
  expect([p.x, p.y]).toEqual([100, 300]);
});
