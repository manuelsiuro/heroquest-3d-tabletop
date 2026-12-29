// What a company that also takes a land's side quests holds along the campaign: the bot plays each chapter
// (bot/bot.ts), and before it the quests of its level with their thanks; then the return visits.
// The villages' works (WORKS) are paid for as soon as the company has their price and a little over.
// Usage: npx tsx scripts/dev/valeGold.ts [campaigns=10] [returns=6] [--region=coast]   (none: Harrow Vale)
import { placeQuestId, WILD_KINDS, wildId } from '../../src/content/world/ids';
import { REGION_IDS } from '../../src/content/world/region';
import { REGIONS } from '../../src/content/world/regions';
import { questById } from '../../src/content/quests';
import { placeOf } from '../../src/content/world/places';
import { withWorld, worldOf } from '../../src/engine/journey';
import { companyGets, companyGold, companyPays, finishQuest, newCampaign, pendingOffer, type Campaign } from '../../src/engine/campaign';
import { betweenQuests, noLog } from '../../bot/botCamp';
import { playQuest } from '../../bot/bot';

const [n = 10, returns = 6] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number);
const region = REGION_IDS.find((id) => process.argv.includes(`--region=${id}`)) ?? 'vale';
const LAND = REGIONS[region];
const WORKS = LAND.works;
const talks = Object.values(LAND.talks).flat();
/** What the villagers give for a quest (the heartstone given, not sold). */
const thanks = (quest: string) => Math.min(Infinity, ...talks.flatMap((x) => x.replies).filter((r) => r.gold && r.facts?.includes(`paid:${quest}`)).map((r) => r.gold!));
const built = new Map<string, string[]>();
const rows = new Map<string, { n: number; purse: number; earned: number; spent: number }>();

const go = (c: Campaign, name: string, id: string, seed: number, extra = 0): Campaign => {
  // (a quest is noted as won where the company stands)
  const at = id.startsWith(`${region}.`) ? placeOf(id.split('@')[0].slice(region.length + 1)) : undefined;
  if (at) c = withWorld(c, { ...worldOf(c), at });
  for (let attempt = 0; attempt < 12; attempt++) {
    const end = playQuest(id, c.party, seed * 100 + attempt, 60, c.blessing).state;
    if (end.phase !== 'won') continue;
    const row = rows.get(name) ?? { n: 0, purse: 0, earned: 0, spent: 0 };
    rows.set(name, row);
    row.n++;
    row.purse += companyGold(c);
    const won = finishQuest(c, end, questById(id).reward, pendingOffer(end)?.options[0]);
    const paid = extra ? companyGets(won, extra) : won;
    row.earned += companyGold(paid) - companyGold(c);
    const after = betweenQuests(paid, noLog());
    const done = new Set(worldOf(after).facts);
    const work = WORKS.find((x) => !done.has(`built:${x.id}`) && (done.has(x.needs) || after.completed.includes(x.needs.slice(4))));
    const now = work && companyGold(after) >= work.cost + 150 ? withWorld(companyPays(after, work.cost), { ...worldOf(after), facts: [...done, `built:${work.id}`] }) : after;
    if (now !== after) built.set(work!.id, [...(built.get(work!.id) ?? []), name]);
    row.spent += companyGold(paid) - companyGold(now);
    return now;
  }
  return c;
};

const sides = LAND.quests.filter((q) => !q.peaceful);
const thanked = (id: string) => { const gold = thanks(id.slice(region.length + 1)); return Number.isFinite(gold) ? gold : 0; };
for (let k = 1; k <= n; k++) {
  let c: Campaign = { ...newCampaign(undefined, 'standard', region), started: k * 1000 };
  LAND.chapters.forEach((q, i) => {
    for (const v of sides.filter((x) => x.order === i + 1 || (i === 0 && x.order === 0))) {
      c = go(c, v.id, placeQuestId(v.id, v.order), k, thanked(v.id));
      c = go(c, `road ${v.order}`, wildId(LAND.lands[0], v.order, k * WILD_KINDS.length + (v.order % WILD_KINDS.length)), k);
    }
    c = go(c, q.id, q.id, k);
  });
  for (let r = 1; r <= returns; r++) c = go(c, `return ${r}`, placeQuestId(sides[r % sides.length].id, 9, true), k * 50 + r);
}
console.log('board            sets out with   brings   spends');
for (const [name, r] of rows) console.log(name.padEnd(16), ...[r.purse, r.earned, r.spent].map((x) => (x / r.n).toFixed(0).padStart(9)));
for (const [id, when] of built) console.log(id.padEnd(10), `${when.length} of ${n}, after:`, [...new Set(when)].join(', '));
