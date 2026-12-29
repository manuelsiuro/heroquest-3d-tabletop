// The drawer's ways into a land's story.
import { placeOf } from '../content/world/places';
import type { RegionId } from '../content/world/region';
import { chaptersOf } from '../content/world/regions';
import { newCampaign, risen, type Campaign } from '../engine/campaign';
import { newWorld } from '../engine/vale';

/** The company of `c`, or a new one, in a land before its `n`th chapter (from 0): it stands at the chapter's place, the chapters before it won. Past the last: all are won. */
export function atChapter(c: Campaign | null, region: RegionId, n: number): Campaign {
  const { party } = c ?? newCampaign();
  const fresh = { ...newCampaign(undefined, c?.difficulty, region), party };
  const chapters = chaptersOf(fresh);
  const at = placeOf(chapters[Math.min(n, chapters.length - 1)].id)!;
  const world = newWorld(region);
  return risen({ ...fresh, completed: chapters.slice(0, n).map((q) => q.id), world: { ...world, at, seen: [...new Set([...world.seen, at])], told: true } });
}
