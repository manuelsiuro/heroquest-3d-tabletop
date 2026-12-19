/**
 * Fingerprint of the rules: the bot plays every quest over 40 seeds, and the events, actions and
 * final states of each run are hashed per quest. The same lines before and after a change prove
 * the change left the rules alone. `npm run rules:hash`; the dev dashboard's Checks page
 * compares the output with a saved baseline.
 *
 * The delve-gen lines after ALL fingerprint the floor generator: a fixed set of delve floors,
 * made from their ids. They stay out of ALL (the written quests' line): a pure refactor of the
 * generator keeps them, a change that moves them bumps DELVE_GEN (src/content/delve/spec.ts).
 */
import { createHash } from 'node:crypto';
import { QUESTS, questById } from '../../src/content/quests';
import { kitFor, playQuest } from '../../tests/bot';

const SEEDS = 40;
const all = createHash('sha256');
QUESTS.forEach((q, order) => {
  const h = createHash('sha256');
  for (let seed = 1; seed <= SEEDS; seed++) {
    const run = playQuest(q.id, kitFor(order), seed * 7919);
    h.update(JSON.stringify(run.events));
    h.update(JSON.stringify(run.actions));
    h.update(JSON.stringify(run.state));
  }
  const d = h.digest('hex').slice(0, 16);
  all.update(d);
  console.log(q.id.padEnd(26), d);
});
console.log('ALL'.padEnd(26), all.digest('hex').slice(0, 16));

const DELVE_SEEDS = [1, 2, 7];
const delveIds = (size: string) => [...DELVE_SEEDS.flatMap((seed) => [0, 1, 2].map((floor) => `delve-${size}-3-${floor}-${seed}`)), `delve-${size}-1-0-1`];
for (const [line, ids] of [
  ['delve-gen-long', delveIds('long')],
  ['delve-gen-vast', delveIds('vast')],
  ['delve-gen-huge', delveIds('huge')],
  ['delve-gen-shapes', ['delve-shapes-1-0-1', 'delve-shapes-2-1-2']],
] as const) {
  const h = createHash('sha256');
  for (const id of ids) h.update(JSON.stringify(questById(id)));
  console.log(line.padEnd(26), h.digest('hex').slice(0, 16));
}
