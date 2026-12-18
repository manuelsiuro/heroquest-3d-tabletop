/**
 * Fingerprint of the rules: the bot plays every quest over 40 seeds, and the events, actions and
 * final states of each run are hashed per quest. The same lines before and after a change prove
 * the change left the rules alone. `npm run rules:hash`; the dev dashboard's Checks page
 * compares the output with a saved baseline.
 */
import { createHash } from 'node:crypto';
import { QUESTS } from '../../src/content/quests';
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
