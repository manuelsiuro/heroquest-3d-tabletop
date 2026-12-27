// The bot plays the whole campaign in order with one kept party, as a player would (bot/bot.ts,
// bot/botCamp.ts): lost quests are tried again, and between two quests it dresses, sells and buys.
// Prints, for each quest, how it went and what the company held as it set out.
// Usage: npx tsx scripts/campaignRun.ts [campaigns=20] [--kits]
// --kits: writes what the first campaigns' companies held into bot/kits.json, the kits quests are measured with,
// and the first one's into src/content/companies.json, those a scenario's own company sets out with.
import { writeFileSync } from 'node:fs';
import { tierOf } from '../src/content/bestiary/haunting';
import { QUESTS } from '../src/content/quests';
import { finishQuest, newCampaign, pendingOffer, type Campaign } from '../src/engine/campaign';
import { huntOf, pouchOf } from '../src/engine/orders';
import { PART_IDS, type Parts } from '../src/content/trophies';
import type { PartyHero } from '../src/engine/types';
import { betweenQuests, findsOf, noLog } from '../bot/botCamp';
import { playQuest } from '../bot/bot';

/** Tries at one quest before a campaign is given up. */
const TRIES = 12;
/** Campaigns whose companies are kept as kits. */
const KITS = 6;

const n = Number(process.argv[2] ?? 20);
const parties: PartyHero[][][] = [];
const noHolding = () => ({ purse: 0, all: 0, worn: 0, tiers: [0, 0, 0, 0, 0, 0], n: 0 });
const rows = QUESTS.map(() => ({ played: 0, first: 0, tries: 0, deaths: 0, chests: 0, chestsOf: 0, found: 0, earned: 0, sold: 0, gear: 0, finds: 0, supplies: 0 }));
/** What the company holds, in the row of the quest it sets out for. */
const holdings = rows.map(noHolding);
const last = noHolding();
let lost = 0;
/** Trophies the quest brought, by kind; and at the campaigns' end, the orders made and what was left over. */
const trophies = rows.map((): Parts => ({}));
const filled = new Map<string, number>();
const over: Parts = {};
const count = (into: Parts, from: Parts) => {
  for (const id of PART_IDS) if (from[id]) into[id] = (into[id] ?? 0) + from[id];
};
const purse = (p: readonly PartyHero[]) => p.reduce((t, h) => t + h.gold, 0);

const hold = (row: typeof last, party: PartyHero[]) => {
  const { all, worn } = findsOf(party);
  row.n++;
  row.purse += purse(party);
  row.all += all.length;
  row.worn += worn.length;
  for (const id of all) row.tiers[tierOf(id)]++;
};

for (let k = 1; k <= n; k++) {
  let c: Campaign = { ...newCampaign(), started: k * 1000 };
  const kits: PartyHero[][] = [];
  QUESTS.every((q, i) => {
    const row = rows[i];
    row.played++;
    kits.push(c.party);
    hold(holdings[i], c.party);
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const end = playQuest(q.id, c.party, k * 100 + attempt, 60, c.blessing, { hunt: huntOf(c, q.id) }).state;
      row.tries++;
      if (attempt === 1) {
        row.deaths += end.heroes.filter((h) => !h.alive).length;
        row.chests += end.chests.filter((x) => x.opened && !x.relic).length;
        row.chestsOf += end.chests.filter((x) => !x.relic).length;
      }
      if (end.phase !== 'won') continue;
      if (attempt === 1) row.first++;
      count(trophies[i], end.hunt?.got ?? {});
      const before = findsOf(c.party).all.length;
      const gold = purse(c.party);
      c = finishQuest(c, end, q.reward, pendingOffer(end)?.options[0]);
      row.found += findsOf(c.party).all.length - before;
      row.earned += purse(c.party) - gold;
      const log = noLog();
      c = betweenQuests(c, log);
      for (const key of ['sold', 'gear', 'finds', 'supplies'] as const) row[key] += log[key];
      return true;
    }
    lost++;
    return false;
  });
  const { held, filled: made } = pouchOf(c);
  for (const id of made) filled.set(id, (filled.get(id) ?? 0) + 1);
  count(over, held);
  if (c.completed.length === QUESTS.length) {
    kits.push(c.party);
    hold(last, c.party);
    parties.push(kits);
  }
}

const f = (x: number, of: number, digits = 0, width = 5) => (of ? (x / of).toFixed(digits) : '-').padStart(width);
console.log('quest         first  tries deaths chests | sets out with: purse finds worn  tiers 1/2/3/4/5        | brings: gold finds | camp: sold  gear finds supplies');
const held = (h: typeof last) => `${f(h.purse, h.n, 0, 6)} ${f(h.all, h.n, 1)} ${f(h.worn, h.n, 1)}  ${h.tiers.slice(1).map((t) => f(t, h.n, 1, 4)).join('/')}`;
QUESTS.forEach((q, i) => {
  const r = rows[i];
  const p = r.played;
  console.log(
    `${q.id.padEnd(13)} ${f(100 * r.first, p, 0, 4)}% ${f(r.tries, p, 2)} ${f(r.deaths, p, 2, 6)} ${f(r.chests, p, 1, 3)}/${(r.chestsOf / p).toFixed(0)} | ${' '.repeat(13)}${held(holdings[i])} | ${f(r.earned, p, 0, 11)} ${f(r.found, p, 1)} | ${f(r.sold, p, 0, 10)} ${f(r.gear, p)} ${f(r.finds, p)} ${f(r.supplies, p, 0, 8)}`,
  );
});
console.log(`${'(after)'.padEnd(40)}| ${' '.repeat(13)}${held(last)}`);
const parts = (p: Parts) => PART_IDS.map((id) => `${id} ${((p[id] ?? 0) / n).toFixed(1)}`).join('  ');
console.log(`\ntrophies a campaign brings, and leaves over\n${QUESTS.map((q, i) => `${q.id.padEnd(13)} ${parts(trophies[i])}`).join('\n')}\n${'(left over)'.padEnd(13)} ${parts(over)}`);
console.log(`orders made: ${([...filled].reduce((t, [, k]) => t + k, 0) / n).toFixed(1)} (${[...filled].sort((a, b) => b[1] - a[1]).map(([id, k]) => `${id} ${Math.round((100 * k) / n)}%`).join(', ')})`);
if (lost) console.log(`${lost} campaigns given up after ${TRIES} tries at a quest`);

if (process.argv.includes('--kits')) {
  // by quest order (one more: the campaign won), then by campaign
  // (what nobody has looked at yet is no part of a kit)
  const plain = (party: PartyHero[]) => party.map(({ finds: { fresh: _, ...finds }, ...h }) => ({ ...h, finds }));
  const kits = [...QUESTS, null].map((_, i) => parties.slice(0, KITS).map((c) => plain(c[i])));
  const written = (list: unknown[], pad: string) => list.map((x) => `${pad}${JSON.stringify(x)}`).join(',\n');
  writeFileSync(new URL('../bot/kits.json', import.meta.url), `[\n${kits.map((k) => ` [\n${written(k, '  ')}\n ]`).join(',\n')}\n]\n`);
  writeFileSync(new URL('../src/content/companies.json', import.meta.url), `[\n${written(kits.map((k) => k[0]), ' ')}\n]\n`);
}
