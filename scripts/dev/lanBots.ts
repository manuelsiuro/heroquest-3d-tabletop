// Bots who sit down at a table that is open (npm run lan) and play beside whoever is there, slowly enough
// to be watched. Usage: npx tsx scripts/dev/lanBots.ts [--port=5320] [--bots=1] [--wait=900] [--lead] [--rest=0] [--play=delve|daily|<scenario>]
// They take the heroes nobody has, are for whatever is asked, and leave the company's decisions to the
// others; with --lead (and nobody else playing a hero) they play the whole story by themselves,
// or with --play a delve of two floors, today's vault or a scenario, with a rest of so many milliseconds before each quest and journey, for a shared screen to catch up.
import { heroTurn } from '../../bot/turn';
import { playDay, playDelve, playStory, playTale, sitDown, together, type Wire } from '../../bot/botTable';
import type { BotRun } from '../../bot/run';
import { campDepth, learners } from '../../src/engine/campaign';
import { betweenQuests, noLog } from '../../bot/botCamp';
import type { CampAction } from '../../src/engine/camp/actions';
import { dayOf } from '../../src/engine/daily';
import { onBoard } from '../../src/engine/queries';
import { step } from '../../src/engine/reducer';
import { HERO_ORDER } from '../../src/engine/types';
import { Link } from '../../src/table/link';
import { activateFor } from '../../src/scenario/customScenarios';
import { companyOf } from '../../src/table/plays';
import { stairs } from '../../src/table/room';
import { heroesOf, playerOf } from '../../src/table/seats';
import type { Room } from '../../src/table/types';

const option = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const port = Number(option('port') ?? 5320);
const wait = Number(option('wait') ?? 900);
const rest = Number(option('rest') ?? 0);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => unknown) => {
  while (!ok()) await pause(20);
};

const { code } = (await (await fetch(`http://localhost:${port}/desk/state`, { headers: { 'x-desk': '1' } })).json()) as { code: string };
const links: Link[] = [];
for (const name of ['Rook', 'Wren', 'Finch', 'Heron'].slice(0, Number(option('bots') ?? 1))) {
  // (a bot has nothing to watch: nobody waits for its screen)
  const link: Link = new Link({ url: `ws://localhost:${port}/table`, code, role: 'classic', keep: () => {}, onState: () => {}, onTurn: (_, _was, now) => link.say({ m: 'seen', rev: now.rev }), onRefused: (why) => console.log(name, why) });
  links.push(link);
  await until(() => link.state.line === 'open' && link.state.room);
  // (the same bots come back to their places)
  const old = link.state.known.find((p) => p.name === name);
  link.say(old ? { m: 'enter', as: old.id } : { m: 'enter', name });
  await until(() => {
    // (one of them leads, and is asked whether it is the next)
    for (const l of links) for (const { knock, as } of l.state.knocks) if (as === old?.id) l.say({ m: 'admit', knock, yes: true });
    return link.state.you;
  });
}
const ours = (id: string | null) => links.find((l) => l.state.you === id);
const room = () => links[0].state.room as unknown as Room;
/** (a scenario's quest is unknown here until its scenario is in the game, as on any device) */
let known = '';
function learn({ at, pack, quest }: Room) {
  if (at !== 'tale' || !quest || quest.day || known === quest.state.questId) return;
  known = quest.state.questId;
  activateFor(pack!, known);
}

if (process.argv.includes('--lead')) {
  const wire: Wire = {
    room: () => (learn(room()), { ...room(), here: room().here.filter(ours), players: room().players.filter((p) => ours(p.id)) }),
    async send(by, order) {
      if (rest && ['setOut', 'journey', 'chapter', 'daily', 'tale'].includes(order.o)) await pause(rest);
      const why = await ours(by)!.send(order);
      await pause(wait);
      return why;
    },
  };
  await sitDown(wire);
  const play = option('play');
  if (play === 'daily') {
    await playDay(wire, dayOf(new Date()));
    process.exit(0);
  }
  if (play && play !== 'delve') {
    console.log(`${play}: ${(await playTale(wire, play)) ? 'over' : 'given up'}`);
    process.exit(0);
  }
  if (!room().campaign) await together(wire, wire.room().here[0], { o: 'begin', region: 'vale', difficulty: 'standard' });
  if (play) console.log(`${await playDelve(wire, `delve-long-2-0-${1 + (Date.now() % 9999)}`, (r) => stairs(r)?.quest ?? null)} floors won`);
  else console.log(`${await playStory(wire)} chapters won`);
  process.exit(0);
}

// (one hero each: the others are the companions)
for (const [i, hero] of HERO_ORDER.filter((h) => !room().seats[h]).slice(0, links.length).entries()) {
  const link = links[i];
  await link.send({ o: 'seat', hero, to: link.state.you });
}
for (;;) {
  await pause(wait);
  learn(room());
  const { vote, quest } = room();
  const campaign = companyOf(room());
  if (vote) {
    const by = vote.picks[vote.by];
    for (const l of links) if (!(l.state.you! in vote.picks)) await l.send({ o: 'pick', option: by ?? 0 });
    continue;
  }
  if (!quest) {
    // what is theirs to settle between two quests
    const { pendingTrinket: offer } = campaign ?? {};
    const own = offer && ours(playerOf(room(), offer.hero));
    if (own) await own.send({ o: 'camp', a: { t: 'trinket', hero: offer.hero, pick: offer.options[0] } });
    else if (campaign && learners(campaign).some((h) => ours(playerOf(room(), h)))) {
      const log = { ...noLog(), did: [] as CampAction[] };
      betweenQuests(campaign, log, campDepth(campaign));
      for (const a of log.did) if ('hero' in a && a.t === 'choose') await ours(playerOf(room(), a.hero))?.send({ o: 'camp', a });
    }
    continue;
  }
  const { state } = quest;
  const offered = state.offer && ours(playerOf(room(), state.offer.hero));
  if (offered) {
    await offered.send({ o: 'act', hero: state.offer!.hero, a: { a: 'pick', trinket: state.offer!.options[0] } });
    continue;
  }
  const link = links.find((l) => heroesOf(room(), l.state.you!).some((id) => state.heroes.some((h) => h.id === id && onBoard(h) && !h.turn.done)));
  if (!link || state.phase !== 'heroes') continue;
  const hero = heroesOf(room(), link.state.you!).find((id) => state.heroes.some((h) => h.id === id && onBoard(h) && !h.turn.done))!;
  const turned = state.active === hero ? state : step(state, { a: 'select', hero }).state;
  const run: BotRun = { state: structuredClone(turned), events: [], actions: [] };
  heroTurn(run);
  for (const a of run.actions) {
    if (a.a === 'select') continue;
    // (somebody else did something meanwhile: it is thought out again)
    if (await link.send({ o: 'act', hero, a })) break;
    await pause(wait);
  }
}
