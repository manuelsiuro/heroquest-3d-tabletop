// The bot plays the whole campaign in order with one kept party, as a player would (bot/bot.ts,
// bot/botCamp.ts): lost quests are tried again, and between two quests it dresses, sells and buys.
// Prints, for each quest, how it went, the foes it met and what the company held as it set out.
// Usage: npx tsx scripts/campaignRun.ts [campaigns=20] [--jobs=4] [--plain] [--difficulty=story|grimdark]
//        [--region=coast] [--cycles=1] [--oaths=lamp,cup] [--kits]
// --jobs: processes that share the campaigns between them.
// --plain: a player who makes little of what they have (plainCamp).
// --region: whose campaign (none: Harrow Vale's).
// --cycles: how many Reckonings each company plays, one after the other (a table for each).
// --oaths: what it swears before each but the first.
// --kits (Harrow Vale's only): writes what the first campaigns' companies held into bot/kits.json, the kits quests are measured with,
// and the first one's into src/content/companies.json, those a scenario's own company sets out with.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tierOf } from '../src/content/bestiary/haunting';
import { MONSTERS } from '../src/content/monsters';
import { REGION_IDS } from '../src/content/world/region';
import { chaptersOf, regionIn } from '../src/content/world/regions';
import { OATH_IDS } from '../src/content/reckoning';
import { companyLevel, finishQuest, newCampaign, pendingOffer, type Campaign } from '../src/engine/campaign';
import { castQuest } from '../src/engine/casting';
import { questBonds } from '../src/engine/bonds';
import { settleLedger } from '../src/engine/ending';
import { beginAgain } from '../src/engine/reckoning';
import { huntOf, pouchOf } from '../src/engine/orders';
import { PART_IDS, type Parts } from '../src/content/trophies';
import type { OrderId } from '../src/content/orders';
import { DIFFICULTIES, type MonsterPlacement, type PartyHero } from '../src/engine/types';
import { betweenQuests, findsOf, noLog, plainCamp, type CampLog } from '../bot/botCamp';
import { playQuest, type Past } from '../bot/bot';

/** Tries at one quest before a campaign is given up. */
const TRIES = 12;
/** Campaigns whose companies are kept as kits. */
const KITS = 12;

const n = Number(process.argv[2] ?? 20);
const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const flag = (name: string) => process.argv.includes(`--${name}`);
const jobs = Number(option('jobs') ?? 1);
const cycles = Number(option('cycles') ?? 1);
const difficulty = DIFFICULTIES.find((d) => d === option('difficulty')) ?? 'standard';
const region = REGION_IDS.find((id) => id === option('region')) ?? 'vale';
const QUESTS = chaptersOf({ region });
const plain = flag('plain');
const sworn = (option('oaths') ?? '').split(',');
const oaths = OATH_IDS.filter((id) => sworn.includes(id));

/** One quest of one campaign. What is counted of the fight is its first try's. */
interface Played extends CampLog {
  cycle: number;
  quest: number;
  won: boolean;
  tries: number;
  rounds: number;
  deaths: number;
  chests: number;
  chestsOf: number;
  casts: number;
  /** The mean ordinary foe, and the boss (none: 0). */
  foe: { n: number; body: number; atk: number };
  boss: { body: number; atk: number };
  /** The company's level as it sets out. */
  level: number;
  holding: Holding;
  found: number;
  earned: number;
  trophies: Parts;
}
/** What a company has. */
interface Holding {
  purse: number;
  all: number;
  worn: number;
  tiers: number[];
}
/** The end of one Reckoning: `given`: the company never won one of its quests. */
interface Ended {
  cycle: number;
  given: boolean;
  holding: Holding;
  over: Parts;
  filled: OrderId[];
}
interface Report {
  played: Played[];
  ended: Ended[];
  kits: PartyHero[][][];
}

const purse = (p: readonly PartyHero[]) => p.reduce((t, h) => t + h.gold, 0);
const mean = (list: readonly number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

function holdingOf(party: PartyHero[]): Holding {
  const { all, worn } = findsOf(party);
  return { purse: purse(party), all: all.length, worn: worn.length, tiers: [1, 2, 3, 4, 5].map((t) => all.filter((id) => tierOf(id) === t).length) };
}

const past = (c: Campaign, id: string): Past => ({ cycle: c.cycle, oaths: c.oaths, lessons: c.lessons, bonds: questBonds(c.bonds), hunt: huntOf(c, id), difficulty, plain });

/** One company plays the whole story once: null if it had to give up. */
function play(c: Campaign, k: number, cycle: number, into: Played[]): { campaign: Campaign; kits: PartyHero[][] } | null {
  const kits: PartyHero[][] = [];
  const won = QUESTS.every((q, quest) => {
    kits.push(c.party);
    const { monsters } = castQuest(q, c.party, k * 100 + 1, { ...c, difficulty });
    const numbers = (of: (m: MonsterPlacement) => boolean) => {
      const foes = monsters.filter(of);
      return { n: foes.length, body: mean(foes.map((m) => m.body ?? MONSTERS[m.type].body)), atk: mean(foes.map((m) => m.atk ?? MONSTERS[m.type].atk)) };
    };
    const log = noLog();
    const row: Played = { cycle, quest, won: false, tries: 0, rounds: 0, deaths: 0, chests: 0, chestsOf: 0, casts: 0, foe: numbers((m) => !m.boss), boss: numbers((m) => Boolean(m.boss)), level: companyLevel(c), holding: holdingOf(c.party), found: 0, earned: 0, trophies: {}, ...log };
    into.push(row);
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const { state: end, actions } = playQuest(q.id, c.party, k * 100 + attempt, 60, c.blessing, past(c, q.id));
      row.tries++;
      if (attempt === 1) {
        const chests = end.chests.filter((x) => !x.relic);
        Object.assign(row, { won: end.phase === 'won', rounds: end.round, deaths: end.heroes.filter((h) => !h.alive).length, chests: chests.filter((x) => x.opened).length, chestsOf: chests.length, casts: actions.filter((a) => a.a === 'cast').length });
      }
      if (end.phase !== 'won') {
        // (out of rounds is a defeat too)
        c = finishQuest(c, { ...end, phase: 'lost' }, 0);
        continue;
      }
      row.trophies = end.hunt?.got ?? {};
      const before = holdingOf(c.party);
      c = finishQuest(c, end, q.reward, pendingOffer(end)?.options[0]);
      row.found = holdingOf(c.party).all - before.all;
      row.earned = purse(c.party) - before.purse;
      c = plain ? plainCamp(c, log) : betweenQuests(c, log);
      Object.assign(row, log);
      return true;
    }
    return false;
  });
  if (!won) return null;
  kits.push(c.party);
  return { campaign: c, kits };
}

/** Campaigns `from` to `to`. */
function run(from: number, to: number): Report {
  const report: Report = { played: [], ended: [], kits: [] };
  for (let k = from; k <= to; k++) {
    let c: Campaign = { ...newCampaign(undefined, difficulty, region), started: k * 1000 };
    for (let cycle = 1; cycle <= cycles; cycle++) {
      const done = play(c, k, cycle, report.played);
      if (!done) {
        report.ended.push({ cycle, given: true, holding: holdingOf([]), over: {}, filled: [] });
        break;
      }
      const { held, filled } = pouchOf(done.campaign);
      report.ended.push({ cycle, given: false, holding: holdingOf(done.campaign.party), over: held, filled });
      if (cycle === 1 && k <= KITS) report.kits.push(done.kits);
      c = beginAgain(settleLedger(done.campaign, regionIn(done.campaign).ending.ways.at(-1)!.id), oaths, k * 1000 + cycle);
    }
  }
  return report;
}

/** The same, in `jobs` processes. */
async function share(): Promise<Report> {
  const each = Math.ceil(n / jobs);
  const parts = Array.from({ length: jobs }, (_, j) => [j * each + 1, Math.min(n, (j + 1) * each)] as const).filter(([from, to]) => from <= to);
  const reports = await Promise.all(
    parts.map(
      ([from, to]) =>
        new Promise<Report>((done, fail) => {
          const child = spawn(process.execPath, [...process.execArgv, process.argv[1], ...process.argv.slice(2), `--part=${from}-${to}`], { stdio: ['ignore', 'pipe', 'inherit'] });
          const out: Buffer[] = [];
          child.stdout.on('data', (d: Buffer) => out.push(d));
          child.on('close', (code) => (code ? fail(new Error(`campaigns ${from} to ${to}: exit ${code}`)) : done(JSON.parse(Buffer.concat(out).toString()) as Report)));
        }),
    ),
  );
  return { played: reports.flatMap((r) => r.played), ended: reports.flatMap((r) => r.ended), kits: reports.flatMap((r) => r.kits) };
}

function print({ played, ended }: Report, cycle: number) {
  const f = (list: readonly number[], digits = 0, width = 5) => (list.length ? mean(list).toFixed(digits) : '-').padStart(width);
  const median = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
  const held = (h: Holding[]) => `${f(h.map((x) => x.purse), 0, 6)} ${f(h.map((x) => x.all), 1)} ${f(h.map((x) => x.worn), 1)}  ${[0, 1, 2, 3, 4].map((t) => f(h.map((x) => x.tiers[t]), 1, 4)).join('/')}`;
  const parts = (p: Parts[]) => PART_IDS.map((id) => `${id} ${f(p.map((x) => x[id] ?? 0), 1, 1)}`).join('  ');
  const rows = QUESTS.map((q, i) => ({ id: q.id.padEnd(13), all: played.filter((r) => r.cycle === cycle && r.quest === i) }));
  const ends = ended.filter((e) => e.cycle === cycle && !e.given);

  if (cycles > 1) console.log(`${cycle > 1 ? '\n' : ''}Reckoning ${cycle}${cycle > 1 && oaths.length ? `, sworn: ${oaths.join(', ')}` : ''}`);
  console.log('quest         first (error) tries rounds deaths casts | foes: Body  dice   boss: Body dice');
  for (const { id, all } of rows) {
    const won = all.filter((r) => r.won);
    const share = won.length / all.length;
    const error = 100 * Math.sqrt((share * (1 - share)) / all.length);
    const boss = all.filter((r) => r.boss.body);
    console.log(`${id} ${(100 * share).toFixed(0).padStart(4)}% ±${error.toFixed(1).padStart(4)}  ${f(all.map((r) => r.tries), 2)} ${String(median(won.map((r) => r.rounds))).padStart(6)} ${f(all.map((r) => r.deaths), 2, 6)} ${f(all.map((r) => r.casts), 1)} | ${f(all.map((r) => r.foe.n), 0, 4)} ${f(all.map((r) => r.foe.body), 1)} ${f(all.map((r) => r.foe.atk), 1)} ${f(boss.map((r) => r.boss.body), 1, 12)} ${f(boss.map((r) => r.boss.atk), 1, 4)}`);
  }
  console.log('\nquest         sets out with: level purse finds worn  tiers 1/2/3/4/5        | brings: gold finds chests | camp: sold  gear finds supplies');
  for (const { id, all } of rows)
    console.log(`${id} ${' '.repeat(15)}${f(all.map((r) => r.level), 1)}${held(all.map((r) => r.holding))} | ${f(all.map((r) => r.earned), 0, 11)} ${f(all.map((r) => r.found), 1)} ${f(all.map((r) => r.chests), 1, 4)}/${f(all.map((r) => r.chestsOf), 0, 1)} | ${f(all.map((r) => r.sold), 0, 10)} ${f(all.map((r) => r.gear))} ${f(all.map((r) => r.finds))} ${f(all.map((r) => r.supplies), 0, 8)}`);
  console.log(`${'(after)'.padEnd(33)} ${held(ends.map((e) => e.holding))}`);
  const given = ended.filter((e) => e.cycle === cycle && e.given).length;
  if (given) console.log(`${given} campaigns given up after ${TRIES} tries at a quest`);

  console.log(`\ntrophies a campaign brings, and leaves over\n${rows.map(({ id, all }) => `${id} ${parts(all.map((r) => r.trophies))}`).join('\n')}\n${'(left over)'.padEnd(13)} ${parts(ends.map((e) => e.over))}`);
  const filled = new Map<OrderId, number>();
  for (const id of ends.flatMap((e) => e.filled)) filled.set(id, (filled.get(id) ?? 0) + 1);
  console.log(`orders made: ${f(ends.map((e) => e.filled.length), 1, 1)} (${[...filled].sort((a, b) => b[1] - a[1]).map(([id, k]) => `${id} ${((100 * k) / ends.length).toFixed(0)}%`).join(', ')})`);
}

const part = option('part')?.split('-').map(Number);
if (part) process.stdout.write(JSON.stringify(run(part[0], part[1])));
else {
  const report = jobs > 1 ? await share() : run(1, n);
  for (let cycle = 1; cycle <= cycles; cycle++) print(report, cycle);

  if (flag('kits') && region === 'vale') {
    // by quest order (one more: the campaign won), then by campaign
    // (what nobody has looked at yet is no part of a kit)
    const bare = (party: PartyHero[]) => party.map(({ finds: { fresh: _, ...finds }, ...h }) => ({ ...h, finds }));
    const kits = [...QUESTS, null].map((_, i) => report.kits.map((c) => bare(c[i])));
    const written = (list: unknown[], pad: string) => list.map((x) => `${pad}${JSON.stringify(x)}`).join(',\n');
    writeFileSync(new URL('../bot/kits.json', import.meta.url), `[\n${kits.map((k) => ` [\n${written(k, '  ')}\n ]`).join(',\n')}\n]\n`);
    writeFileSync(new URL('../src/content/companies.json', import.meta.url), `[\n${written(kits.map((k) => k[0]), ' ')}\n]\n`);
  }
}
