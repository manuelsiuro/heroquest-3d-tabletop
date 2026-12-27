// The bot plays the whole campaign in order with one kept party, as a player would (bot/bot.ts,
// bot/botCamp.ts): lost quests are tried again, and between two quests it dresses, sells and buys.
// Prints, for each quest, how it went and what the company held as it set out.
// Usage: npx tsx scripts/campaignRun.ts [campaigns=20] [--kits] [--cycles=1] [--oaths=lamp,cup]
// --cycles: how many Reckonings each company plays, one after the other (a table for each).
// --oaths: what it swears before each but the first.
// --kits: writes what the first campaigns' companies held into bot/kits.json, the kits quests are measured with,
// and the first one's into src/content/companies.json, those a scenario's own company sets out with.
import { writeFileSync } from 'node:fs';
import { tierOf } from '../src/content/bestiary/haunting';
import { QUESTS } from '../src/content/quests';
import { OATH_IDS } from '../src/content/reckoning';
import { finishQuest, newCampaign, pendingOffer, type Campaign } from '../src/engine/campaign';
import { questBonds } from '../src/engine/bonds';
import { settleLedger } from '../src/engine/ending';
import { beginAgain } from '../src/engine/reckoning';
import { huntOf, pouchOf } from '../src/engine/orders';
import { PART_IDS, type Parts } from '../src/content/trophies';
import type { PartyHero } from '../src/engine/types';
import { betweenQuests, findsOf, noLog } from '../bot/botCamp';
import { playQuest, type Past } from '../bot/bot';

/** Tries at one quest before a campaign is given up. */
const TRIES = 12;
/** Campaigns whose companies are kept as kits. */
const KITS = 6;

const n = Number(process.argv[2] ?? 20);
const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const cycles = Number(option('cycles') ?? 1);
const sworn = (option('oaths') ?? '').split(',');
const oaths = OATH_IDS.filter((id) => sworn.includes(id));
const parties: PartyHero[][][] = [];
const noHolding = () => ({ purse: 0, all: 0, worn: 0, tiers: [0, 0, 0, 0, 0, 0], n: 0 });
const noRows = () => QUESTS.map(() => ({ played: 0, first: 0, tries: 0, deaths: 0, chests: 0, chestsOf: 0, found: 0, earned: 0, sold: 0, gear: 0, finds: 0, supplies: 0 }));
/** What happened in each Reckoning; `holdings`: what the company holds, in the row of the quest it sets out for; `trophies`: what each quest brought; `filled` and `over`: the orders made by its end, and what was left over. */
const tables = Array.from({ length: cycles }, () => ({ rows: noRows(), holdings: QUESTS.map(noHolding), last: noHolding(), lost: 0, trophies: QUESTS.map((): Parts => ({})), over: {} as Parts, filled: new Map<string, number>() }));
const count = (into: Parts, from: Parts) => {
  for (const id of PART_IDS) if (from[id]) into[id] = (into[id] ?? 0) + from[id];
};
const purse = (p: readonly PartyHero[]) => p.reduce((t, h) => t + h.gold, 0);

/** (the kits are measured without bonds: a company that begins again has kept its own) */
const past = ({ cycle, oaths: kept, bonds }: Campaign): Past => ({ cycle, oaths: kept, ...(cycles > 1 ? { bonds: questBonds(bonds) } : {}) });

type Table = (typeof tables)[number];
const hold = (row: Table['last'], party: PartyHero[]) => {
  const { all, worn } = findsOf(party);
  row.n++;
  row.purse += purse(party);
  row.all += all.length;
  row.worn += worn.length;
  for (const id of all) row.tiers[tierOf(id)]++;
};

/** One company plays the whole story once: null if it had to give up. */
function play(c: Campaign, k: number, { rows, holdings, last, trophies }: Table): { campaign: Campaign; kits: PartyHero[][] } | null {
  const kits: PartyHero[][] = [];
  const won = QUESTS.every((q, i) => {
    const row = rows[i];
    row.played++;
    kits.push(c.party);
    hold(holdings[i], c.party);
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const end = playQuest(q.id, c.party, k * 100 + attempt, 60, c.blessing, { ...past(c), hunt: huntOf(c, q.id) }).state;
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
    return false;
  });
  if (!won) return null;
  kits.push(c.party);
  hold(last, c.party);
  return { campaign: c, kits };
}

for (let k = 1; k <= n; k++) {
  let c: Campaign = { ...newCampaign(), started: k * 1000 };
  for (const [i, table] of tables.entries()) {
    const done = play(c, k, table);
    if (!done) {
      table.lost++;
      break;
    }
    const { held, filled } = pouchOf(done.campaign);
    for (const id of filled) table.filled.set(id, (table.filled.get(id) ?? 0) + 1);
    count(table.over, held);
    if (!i) parties.push(done.kits);
    c = beginAgain(settleLedger(done.campaign, 'kept'), oaths, k * 1000 + i + 1);
  }
}

const f = (x: number, of: number, digits = 0, width = 5) => (of ? (x / of).toFixed(digits) : '-').padStart(width);
const held = (h: Table['last']) => `${f(h.purse, h.n, 0, 6)} ${f(h.all, h.n, 1)} ${f(h.worn, h.n, 1)}  ${h.tiers.slice(1).map((t) => f(t, h.n, 1, 4)).join('/')}`;
const parts = (p: Parts, of: number) => PART_IDS.map((id) => `${id} ${f(p[id] ?? 0, of, 1, 1)}`).join('  ');
tables.forEach(({ rows, holdings, last, lost, trophies, over, filled }, cycle) => {
  if (cycles > 1) console.log(`${cycle ? '\n' : ''}Reckoning ${cycle + 1}${cycle && oaths.length ? `, sworn: ${oaths.join(', ')}` : ''}`);
  console.log('quest         first  tries deaths chests | sets out with: purse finds worn  tiers 1/2/3/4/5        | brings: gold finds | camp: sold  gear finds supplies');
  QUESTS.forEach((q, i) => {
    const r = rows[i];
    const p = r.played;
    console.log(
      `${q.id.padEnd(13)} ${f(100 * r.first, p, 0, 4)}% ${f(r.tries, p, 2)} ${f(r.deaths, p, 2, 6)} ${f(r.chests, p, 1, 3)}/${(r.chestsOf / p).toFixed(0)} | ${' '.repeat(13)}${held(holdings[i])} | ${f(r.earned, p, 0, 11)} ${f(r.found, p, 1)} | ${f(r.sold, p, 0, 10)} ${f(r.gear, p)} ${f(r.finds, p)} ${f(r.supplies, p, 0, 8)}`,
    );
  });
  console.log(`${'(after)'.padEnd(40)}| ${' '.repeat(13)}${held(last)}`);
  if (lost) console.log(`${lost} campaigns given up after ${TRIES} tries at a quest`);
  console.log(`\ntrophies a campaign brings, and leaves over\n${QUESTS.map((q, i) => `${q.id.padEnd(13)} ${parts(trophies[i], rows[i].played)}`).join('\n')}\n${'(left over)'.padEnd(13)} ${parts(over, last.n)}`);
  console.log(`orders made: ${f([...filled].reduce((t, [, k]) => t + k, 0), last.n, 1, 1)} (${[...filled].sort((a, b) => b[1] - a[1]).map(([id, k]) => `${id} ${f(100 * k, last.n, 0, 1)}%`).join(', ')})`);
});

if (process.argv.includes('--kits')) {
  // by quest order (one more: the campaign won), then by campaign
  // (what nobody has looked at yet is no part of a kit)
  const plain = (party: PartyHero[]) => party.map(({ finds: { fresh: _, ...finds }, ...h }) => ({ ...h, finds }));
  const kits = [...QUESTS, null].map((_, i) => parties.slice(0, KITS).map((c) => plain(c[i])));
  const written = (list: unknown[], pad: string) => list.map((x) => `${pad}${JSON.stringify(x)}`).join(',\n');
  writeFileSync(new URL('../bot/kits.json', import.meta.url), `[\n${kits.map((k) => ` [\n${written(k, '  ')}\n ]`).join(',\n')}\n]\n`);
  writeFileSync(new URL('../src/content/companies.json', import.meta.url), `[\n${written(kits.map((k) => k[0]), ' ')}\n]\n`);
}
