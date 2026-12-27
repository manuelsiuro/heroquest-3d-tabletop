import { QuestDef } from '../../engine/types';

/** A ruined churchyard at night: take the bell's silver clapper from the mausoleum and slip out by the sexton's gate. */
export const BELLFIELD: QuestDef = {
  id: 'bellfield',
  order: 2,
  map: [
    '########################',
    '#BBBBB#.CCCCCCCCC#DDDDD#',
    '#BBBBB#.CCCCCCCCC#DDDDD#',
    '#BBBBB..CCCCCCCCC#DDDDD#',
    '#BBBBB#.CCCCCCCCC#DDDDD#',
    '#######.CCCCCCCCC###.###',
    '#.......CCCCCCCCC#.....#',
    '#.AAAAA#FFFFFFFFFEEEEE.#',
    '#.AAAAA#FFFFFFFFFEEEEE.#',
    '#.AAAAA#FFFFFFFFFEEEEE.#',
    '#.AAAAA#FFFFFFFFFEEEEE.#',
    '#.AAAAA#FFFFFFFFFEEEEE.#',
    '#.AAAAA.FFFFFFFFFEEEEE.#',
    '#.......FFFFFFFFF......#',
    '########################',
  ],
  // the lychgate yard, the chapel, the north and south grave yards, the east yard, the mausoleum
  themes: { A: 'hall', B: 'shrine', C: 'crypt', D: 'crypt', E: 'crypt', F: 'hall' },
  biome: 'graveyard',
  habitats: ['swamp', 'crypts', 'lair'],
  start: [
    [2, 11],
    [3, 11],
    [2, 12],
    [3, 12],
  ],
  exit: [22, 13],
  doors: [
    { x: 4, y: 7, d: 'N' },
    { x: 6, y: 12, d: 'E' },
    { x: 7, y: 12, d: 'E' },
    { x: 5, y: 3, d: 'E' },
    { x: 7, y: 3, d: 'E' },
    { x: 12, y: 6, d: 'S' },
    { x: 16, y: 10, d: 'E' },
    { x: 21, y: 8, d: 'E' },
    { x: 19, y: 7, d: 'N' },
    { x: 20, y: 5, d: 'N' },
    { x: 16, y: 13, d: 'E' },
  ],
  monsters: [
    { type: 'ghoul', x: 10, y: 3 },
    { type: 'skeleton', x: 13, y: 2 },
    { type: 'ghoul', x: 11, y: 10 },
    { type: 'skeleton', x: 14, y: 12 },
    { type: 'dapplehide_faun', x: 22, y: 12 },
    // the sexton, Old Wendle of the Scythe
    { type: 'scythe_wizard', x: 20, y: 11, fixed: true },
    { id: 'bellringer', type: 'barrowguard_wight', name: 'boss.bellringer', boss: true, x: 19, y: 2, body: 4, atk: 2, def: 1, phase2At: 2 },
    { type: 'linen_walker', x: 21, y: 4 },
    { type: 'ghoul', x: 16, y: 1 },
    { type: 'skeleton', x: 8, y: 7 },
    { type: 'skeleton', x: 15, y: 7 },
    { type: 'linen_walker', x: 18, y: 8 },
  ],
  chests: [
    { id: 'clapper_chest', x: 22, y: 2, gold: 60, relic: 'silver_clapper' },
    { x: 4, y: 4, gold: 50, items: ['draught'] },
    { x: 15, y: 8, gold: 40, items: ['holy_water'], kind: 'ornate', valuables: ['garnet'], finds: ['bellbreaker'] },
  ],
  furniture: [
    { type: 'altar', x: 3, y: 1 },
    { type: 'brazier', x: 1, y: 1 },
    { type: 'brazier', x: 5, y: 1 },
    { type: 'sarcophagus', x: 10, y: 2, w: 2 },
    { type: 'sarcophagus', x: 14, y: 3, h: 2, rot: 1 },
    { type: 'sarcophagus', x: 10, y: 9, w: 2 },
    { type: 'sarcophagus', x: 19, y: 9, h: 2, rot: 1 },
    { type: 'sarcophagus', x: 19, y: 1, w: 2 },
  ],
  traps: [
    { x: 7, y: 5, type: 'pit' },
    { x: 13, y: 9, type: 'spear' },
  ],
  // grave mist pooling in the yards, headstones toppled across the paths
  terrain: [
    { type: 'dark', x: 8, y: 1, w: 2, h: 2 },
    { type: 'dark', x: 15, y: 11, w: 2, h: 2 },
    { type: 'dark', x: 20, y: 7, w: 2 },
    { type: 'rubble', x: 5, y: 9 },
    { type: 'rubble', x: 12, y: 5 },
    { type: 'rubble', x: 9, y: 12 },
    { type: 'rubble', x: 18, y: 11 },
  ],
  // weeping statues over the graves
  pieces: [
    { type: 'statue', x: 12, y: 3 },
    { type: 'statue', x: 9, y: 8 },
  ],
  objective: { kind: 'retrieve', relic: 'silver_clapper' },
  wanderer: 'dusk_jackal',
  triggers: [
    {
      id: 'bell',
      when: { kind: 'round', n: 7 },
      spawn: [
        { type: 'rattling_bones', x: 1, y: 6 },
        { type: 'rattling_bones', x: 1, y: 7 },
      ],
      message: 'msg.bellfield.bell',
    },
  ],
  prize: 'sidelong_rune',
  // sheltering in the chapel
  traders: [{ trader: 'apothecary', x: 1, y: 3 }],
  reward: 225,
};
