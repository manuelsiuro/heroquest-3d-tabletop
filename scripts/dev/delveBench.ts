// Times the rules on delve floors: line of sight, and the bot playing a floor (each step's cost).
// Usage: npx tsx scripts/dev/delveBench.ts [size=stress] [seed=1] [rounds=12]
import { questById } from '../../src/content/quests';
import { delveId, type DelveSize } from '../../src/content/delve/spec';
import { computeVisible } from '../../src/engine/los';
import { boardOf } from '../../src/engine/board';
import { createGame } from '../../src/engine/state';
import { kitFor, playQuest } from '../../tests/bot';
import { step } from '../../src/engine/reducer';

const size = (process.argv[2] ?? 'stress') as DelveSize;
const seed = Number(process.argv[3] ?? 1);
const rounds = Number(process.argv[4] ?? 12);
const id = delveId({ size, floors: 1, floor: 0, seed });
let t = performance.now();
const q = questById(id);
console.log(`${id}: generated in ${(performance.now() - t).toFixed(0)} ms`);
const b = boardOf(q);
const s = createGame(q, kitFor(q.order), 1);
// line of sight: as the game starts, then with every door open (the worst case)
t = performance.now();
for (let i = 0; i < 20; i++) computeVisible(b, s);
console.log(`computeVisible, doors shut: ${((performance.now() - t) / 20).toFixed(2)} ms`);
for (const d of s.doors) d.open = true;
t = performance.now();
for (let i = 0; i < 5; i++) computeVisible(b, s);
console.log(`computeVisible, every door open: ${((performance.now() - t) / 5).toFixed(2)} ms`);
// the bot plays: time per action through the real reducer
let steps = 0;
let slowest = 0;
const orig = step;
t = performance.now();
const run = playQuest(id, kitFor(q.order), 1, rounds);
const ms = performance.now() - t;
steps = run.actions.length;
console.log(`bot: ${steps} actions in ${rounds} rounds max, ${ms.toFixed(0)} ms (${(ms / Math.max(1, steps)).toFixed(2)} ms per action incl. the bot's own thinking), phase ${run.state.phase}, round ${run.state.round}`);
void orig;
void slowest;
