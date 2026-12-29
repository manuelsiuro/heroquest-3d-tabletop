// The random player (bot/fuzz.ts) over a few games of every kind, and the random traveller (bot/fuzzRoad.ts)
// over every land's map. The long runs: npm run fuzz, npm run fuzz -- road.
import { expect, it } from 'vitest';
import { fuzz, fuzzGame } from '../bot/fuzz';
import { fuzzRoad, progress } from '../bot/fuzzRoad';
import { REGION_LIST } from '../src/content/world/regions';
import { mendCampaign, mendGame, soundGame } from '../src/game/saveCheck';

it('any legal action, in any quest, leaves a sound game that goes on the same from its save', () => {
  const done = new Set<string>();
  for (let n = 1; n <= 40; n++) {
    const g = fuzzGame(n);
    const r = fuzz(g, 200, (s) => (soundGame(s) ? mendGame(s) : null));
    expect(r.flaw, `game ${n}, ${g.questId}: npm run fuzz -- 1 ${n}`).toBeUndefined();
    for (const k of Object.keys(r.done)) done.add(k);
  }
  // most of what can be done was
  expect(done.size).toBeGreaterThan(18);
});

it.each(REGION_LIST)('any journey in $id costs what its map said, and goes on the same from its save', ({ id, rules, tracks, lands }) => {
  const done: Record<string, number> = {};
  let chapters = 0;
  for (let n = 1; n <= 3; n++) {
    const r = fuzzRoad(id, n, 250, mendCampaign);
    expect(r.flaw, `npm run fuzz -- road 1 ${n} 250 ${id}`).toBeUndefined();
    for (const [k, v] of Object.entries(r.done)) done[k] = (done[k] ?? 0) + v;
    chapters += progress(r.end).chapters;
  }
  expect(chapters).toBeGreaterThan(8);
  // the land's own rules came up
  if (rules.noonMeals) expect(done.heat).toBeGreaterThan(0);
  if (rules.slow && lands.includes(rules.slow.land)) expect(done.slowed).toBeGreaterThan(0);
  if (tracks.some((t) => t.open)) expect(done.wait).toBeGreaterThan(0);
  for (const k of ['walk', 'meet', 'ambush', 'deed', 'camp', 'quest', 'chapter', 'village']) expect(done[k], k).toBeGreaterThan(0);
}, 30_000);
