// What can be done with finds between quests (at the camp, on the results screen), and its sound.
import type { CampAction } from '../../engine/camp/actions';
import type { CampDo } from '../../engine/camp/step';
import { audio } from '../../game/audio';
import type { FindActions } from '../hud/Finds';

export function campActions(act: CampDo): FindActions {
  const change = (a: CampAction) => {
    audio.play('click');
    act(a);
  };
  return {
    wear: (hero, id) => change({ t: 'wear', hero, id }),
    shed: (hero, slot) => change({ t: 'shed', hero, slot }),
    give: (hero, to, id) => change({ t: 'give', hero, to, id }),
    look: (hero, ids) => void act({ t: 'look', hero, ids }),
  };
}
