// The random player (bot/fuzz.ts) over a few games of every kind. The long run: npm run fuzz.
import { expect, it } from 'vitest';
import { fuzz, fuzzGame } from '../bot/fuzz';
import { mendGame, soundGame } from '../src/game/saveCheck';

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
