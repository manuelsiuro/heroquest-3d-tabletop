// The long run of the random player (bot/fuzz.ts): any legal action, game after game, and what must
// hold after each. Usage: npm run fuzz -- [games=400] [first=1] [steps=1500]
// With `road` first, the random traveller (bot/fuzzRoad.ts) over the lands' maps, a land after the other:
// npm run fuzz -- road [travellers=200] [first=1] [steps=600] [land]
import { fuzz, fuzzGame } from '../../bot/fuzz';
import { fuzzRoad, progress } from '../../bot/fuzzRoad';
import { REGION_IDS } from '../../src/content/world/region';
import { mendCampaign, mendGame, soundGame } from '../../src/game/saveCheck';

const args = process.argv.slice(2).filter((a) => a !== '--');
const add = (to: Record<string, number>, more: Record<string, number>) => {
  for (const [k, v] of Object.entries(more)) to[k] = (to[k] ?? 0) + v;
};
let failed = 0;

function boards([games = 400, first = 1, steps = 1500]: number[]) {
  const done: Record<string, number> = {};
  const ends: Record<string, number> = {};
  let total = 0;
  for (let n = first; n < first + games; n++) {
    const g = fuzzGame(n);
    const r = fuzz(g, steps, (s) => (soundGame(s) ? mendGame(s) : null));
    total += r.steps;
    add(done, r.done);
    add(ends, { [r.end.phase]: 1 });
    if (!r.flaw) continue;
    failed++;
    console.log(`game ${n} ${g.questId} step ${r.steps} round ${r.end.round}\n  ${r.flaw}`);
  }
  console.log(`${games} games, ${total} actions, ${failed} with a flaw`, ends);
  console.log(done);
}

function roads([travellers = 200, first = 1, steps = 600]: number[], land?: string) {
  for (const region of REGION_IDS.filter((id) => !land || id === land)) {
    const done: Record<string, number> = {};
    const far = { chapters: 0, of: 0, places: 0 };
    let flawed = 0;
    for (let n = first; n < first + travellers; n++) {
      const r = fuzzRoad(region, n, steps, mendCampaign);
      add(done, r.done);
      add(far, progress(r.end));
      if (!r.flaw) continue;
      flawed++;
      console.log(r.flaw);
    }
    failed += flawed;
    console.log(`${region}: ${travellers} travellers, ${flawed} with a flaw; chapters won ${far.chapters} of ${far.of}, places won ${(far.places / travellers).toFixed(1)} each`);
    console.log(done);
  }
}

if (args[0] === 'road') roads(args.slice(1, 4).map(Number), args[4]);
else boards(args.map(Number));
if (failed) process.exitCode = 1;
