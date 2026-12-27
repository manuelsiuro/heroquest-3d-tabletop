// What can be done with finds between quests (at the camp, on the results screen), and its sound.
import { campGive, campLook, campShed, campWear, type Campaign } from '../../engine/campaign';
import { audio } from '../../game/audio';
import type { FindActions } from '../hud/Finds';

export function campActions(campaign: Campaign, onChange: (c: Campaign) => void): FindActions {
  const change = (next: Campaign) => {
    audio.play('click');
    onChange(next);
  };
  return {
    wear: (hero, id) => change(campWear(campaign, hero, id)),
    shed: (hero, slot) => change(campShed(campaign, hero, slot)),
    give: (hero, to, id) => change(campGive(campaign, hero, to, id)),
    look: (hero, ids) => onChange(campLook(campaign, hero, ids)),
  };
}
