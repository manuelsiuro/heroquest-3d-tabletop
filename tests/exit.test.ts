// The way out: whoever may end the quest by leaving can always do so, and a tap on it never does nothing.
import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { boardOfState, reachable, wayOut } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import type { GameState, HeroClass, QuestDef } from '../src/engine/types';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { pickOutcome } from '../src/ui/screens/game/pick';
import { hero, sandbox, tile } from './helpers';

const CARRIED = QUESTS.filter((q) => q.exit && (q.objective.kind === 'retrieve' || q.objective.kind === 'rescue'));

/** The goal is in the sellsword's hands, all is known and quiet, and the runesmith stands on the way out. */
function blocked(q: QuestDef, done = true): GameState {
  const s = sandbox(q, 1, { quietEvents: true });
  s.explored.fill(1);
  s.entered = Array.from({ length: 40 }, (_, i) => i);
  s.traps = [];
  s.keys = undefined;
  for (const d of s.doors) d.open = true;
  const [x, y] = q.exit!;
  const b = boardOfState(s);
  Object.assign(hero(s, 'runesmith'), { x, y });
  // the carrier next to it
  const side = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => [x + dx, y + dy]).find(([cx, cy]) => cx >= 0 && cy >= 0 && cx < b.w && cy < b.h && b.region[cy * b.w + cx] >= 0 && !b.solid[cy * b.w + cx])!;
  Object.assign(hero(s, 'sellsword'), { x: side[0], y: side[1] });
  for (const h of s.heroes) Object.assign(h.turn, { rolled: 8, moveLeft: 8, done: false });
  if (done && q.objective.kind === 'retrieve') hero(s, 'sellsword').relic = q.objective.relic;
  if (done && q.objective.kind === 'rescue') Object.assign(s.companion!, { freed: true, leader: 'sellsword', x, y });
  return s;
}
const tap = (s: GameState, active: HeroClass, figure: string | null = null) => {
  s.active = active;
  const [x, y] = QUESTS.find((q) => q.id === s.questId)!.exit!;
  return pickOutcome(s, null, [], { tile: tile(s, x, y), figure, door: null });
};

describe('the way out', () => {
  it('is there for several quests that bring something or someone out', () => {
    expect(CARRIED.map((q) => q.id)).toEqual(expect.arrayContaining(['bellfield', 'cartographer']));
  });

  for (const q of CARRIED) {
    it(`${q.id}: a friend on the stairs does not keep the carrier in`, () => {
      const s = blocked(q);
      const i = tile(s, q.exit![0], q.exit![1]);
      expect(reachable(s, 'sellsword').has(i)).toBe(true);
      expect(reachable(s, 'ranger').has(i)).toBe(false);
      // by the carrier's own tap, on the stairs or on the friend, or by anyone else's
      for (const [active, figure] of [['sellsword', null], ['sellsword', 'hero:runesmith'], ['runesmith', null], ['runesmith', 'hero:runesmith'], ['ranger', null]] as const) {
        const at = structuredClone(s);
        const out = tap(at, active, figure);
        expect(out, `${active} ${figure}`).toHaveProperty('dispatch');
        const r = step(at, (out as { dispatch: Parameters<typeof step>[1] }).dispatch);
        expect([r.error ?? null, r.state.phase], `${active} ${figure}`).toEqual([null, 'won']);
      }
    });

    it(`${q.id}: before the goal is met, a tap there says what is missing`, () => {
      const s = blocked(q, false);
      expect(s.heroes.some((h) => wayOut(s, h, tile(s, q.exit![0], q.exit![1])))).toBe(false);
      const key = q.objective.kind === 'retrieve' ? 'hud.exit.relic' : 'hud.exit.friend';
      expect(tap(s, 'runesmith')).toEqual({ toast: key });
      Object.assign(hero(s, 'runesmith'), { x: hero(s, 'ranger').x, y: hero(s, 'ranger').y });
      hero(s, 'runesmith').alive = false;
      expect(tap(s, 'sellsword')).toMatchObject({ dispatch: { a: 'move' }, say: key });
      expect(key in en && key in fr).toBe(true);
      if (q.objective.kind === 'retrieve') expect(`relic.${q.objective.relic}` in fr).toBe(true);
    });
  }
});
