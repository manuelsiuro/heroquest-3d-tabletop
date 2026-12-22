// How each spell looks, sounds and jolts the camera: a spell's own visuals (spells.ts), or an item's in the
// school's colours. A new spell fails to compile until it has its line.

import type { ItemFx, SpellVisual } from '../types';
import { ITEM_FX } from './items';
import type { FxKit, V3 } from './kit';
import { OWN_SPELLS } from './spells';
import { TINTS, type TintId } from './tints';

interface SpellFx {
  /** Returns its length in seconds. */
  play(k: FxKit, from: V3, to: V3): number;
  /** How hard it jolts the camera as it lands. */
  shake?: number;
  /** Its sound, when not its school's. */
  sound?: string;
}

const like = (kind: ItemFx, tint: TintId, o: { reach?: number; sound?: string } = {}): SpellFx => ({
  play: (k, from, to) => ITEM_FX[kind].play({ k, from, to, tint: TINTS[tint], reach: o.reach ?? 1, size: 1, arc: 0, time: 0.3 }),
  shake: ITEM_FX[kind].shake,
  sound: o.sound,
});

export const SPELL_FX: Record<SpellVisual, SpellFx> = {
  ...OWN_SPELLS,
  coalfield: like('fireball', 'ember'),
  // the fire runs out over the floor to the whole company
  rallying_blaze: {
    play: (k, from, to) => {
      like('lightwave', 'ember', { reach: 2.5 }).play(k, from, to);
      return like('strength', 'ember').play(k, from, to);
    },
    sound: 'spell_kindle',
  },
  frost_wave: like('frostWave', 'frost', { reach: 2 }),
  // what follows cracks the armour (the findFoe event)
  brittle: { ...like('curse', 'frost'), sound: 'item_sunder' },
  tempest: like('tempest', 'storm', { reach: 3 }),
  // the bolt the caster leaps along; vanishing and appearing are the warp event's
  stormstep: OWN_SPELLS.chain_lightning,
  bramble_lash: like('pull', 'grove', { sound: 'item_pull' }),
  purify: like('cleanse', 'grove', { sound: 'item_cleanse' }),
};
