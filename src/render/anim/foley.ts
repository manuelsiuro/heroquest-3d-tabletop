// Which family of sounds a blow belongs to, by who strikes and with what.

import type { Actor, GameState } from '../../engine/types';
import { heroById, monsterById } from '../../engine/queries';

type WeaponFoley = 'blade' | 'heavy' | 'blunt' | 'pierce';

/** The sound family of an attacker's weapon. */
export function weaponFoleyClass(s: GameState, a: Actor, ranged: boolean): WeaponFoley {
  if (ranged) return 'pierce';
  if (a.kind === 'hero') {
    const h = heroById(s, a.id);
    const w = h?.equipment.weapon;
    if (w === 'war_axe') return 'heavy';
    if (w === 'staff') return 'blunt';
    if (w === 'short_sword' || w === 'broadsword') return 'blade';
    if (a.id === 'runesmith') return 'heavy';
    if (a.id === 'arcanist') return 'blunt';
    return 'blade';
  }
  if (a.kind === 'monster') {
    const m = monsterById(s, a.id);
    if (!m) return 'blade';
    if (m.boss || m.type === 'hulk' || m.type === 'orc_crusher' || m.type === 'sentinel' || m.type === 'hollow_king') return 'heavy';
    if (m.type === 'skeleton' || m.type === 'ghoul') return 'blunt';
    return 'blade';
  }
  return 'blade';
}
