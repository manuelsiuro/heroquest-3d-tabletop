// How a class's two talent paths fare against each other: the campaign's quests played by the bot with
// the kits of companies that far on, one class's choices made along each path, the others' as the bot
// likes them. A path's row at level 9 or 10 has all four of its talents.
// Usage: npx tsx scripts/dev/pathWins.ts [seeds=60] [quest orders=4,6,8,9] [class]
import { ADVICE, TALENT_PATHS, type Build } from '../../src/content/growth';
import { QUESTS } from '../../src/content/quests';
import { newCampaign, risen } from '../../src/engine/campaign';
import { HERO_ORDER, type HeroClass, type PartyHero } from '../../src/engine/types';
import { makeChoices } from '../../bot/botCamp';
import { kitFor, playQuest } from '../../bot/bot';

const seeds = Number(process.argv[2] ?? 60);
const orders = (process.argv[3] ?? '4,6,8,9').split(',').map(Number);
const only = process.argv[4];

/** The kit of that order with its levels' choices made again. */
function company(order: number, seed: number, builds: Record<HeroClass, Build>): PartyHero[] {
  const party = kitFor(order, seed).map(({ level: _, rises: _r, talents: _t, ...h }): PartyHero => h);
  return makeChoices(risen({ ...newCampaign(), party, past: order }), builds).party;
}

/** Won, and heroes lost a run, for each quest. */
function row(name: string, builds: Record<HeroClass, Build>) {
  let score = 0;
  const cells = orders.map((order) => {
    let won = 0;
    let lost = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const { state } = playQuest(QUESTS[order].id, company(order, seed, builds), seed);
      if (state.phase === 'won') won++;
      lost += state.heroes.filter((h) => !h.alive).length;
    }
    // (hardship, as tests/balance.test.ts has it)
    score += lost / seeds + 4 * (1 - won / seeds);
    return `${String(Math.round((100 * won) / seeds)).padStart(3)}% ${(lost / seeds).toFixed(2)}`;
  });
  console.log(`${name.padEnd(22)} ${cells.join('   ')}   hardship ${(score / orders.length).toFixed(2)}`);
}

console.log(`${''.padEnd(22)} ${orders.map((o) => QUESTS[o].id.slice(0, 9).padEnd(9)).join('   ')}`);
row('(the bot’s)', ADVICE);
for (const cls of HERO_ORDER) {
  if (only && cls !== only) continue;
  for (const { id, talents: [a, b, c, top] } of TALENT_PATHS[cls]) row(`${cls} ${id}`, { ...ADVICE, [cls]: { ...ADVICE[cls], talents: [a, b, top, c] } });
}
