// The sign beside each place's name on the vale's map, and which names matter most where there is no room for all.
import { PLACES, type PlaceId } from '../../content/world/places';
import type { Campaign } from '../../engine/campaign';
import { errands, returnBoard, worldOf } from '../../engine/journey';
import { wonAt } from '../../engine/vale';
import { ERRAND_LOOK } from './Errands';
import type { PlaceMark } from './PlaceNames';

export function placeMarks(c: Campaign, sel: PlaceId): PlaceMark[] {
  const w = worldOf(c);
  const owed = errands(c);
  return w.seen.map((p) => {
    const errand = owed.find((e) => e.at === p && !e.later);
    const done = wonAt(w, p);
    const toWin = !done && Boolean(PLACES[p].story ?? PLACES[p].quest);
    const sign: Pick<PlaceMark, 'icon' | 'tint'> = errand
      ? ERRAND_LOOK[errand.kind]
      : returnBoard(c, p)
        ? { icon: 'swords', tint: 'text-[#d9a35a]' }
        : done
          ? { icon: 'check', tint: 'text-[#d9a35a]' }
          : { icon: PLACES[p].village ? 'door' : toWin ? 'swords' : 'search' };
    return { id: p, ...sign, rank: p === sel ? 0 : p === w.at ? 1 : errand ? 2 : PLACES[p].village ? 3 : toWin ? 4 : done ? 6 : 5, keep: p === w.at || errand?.kind === 'story' };
  });
}
