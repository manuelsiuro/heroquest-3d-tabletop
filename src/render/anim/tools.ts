// The tools of the Deep Vaults' rooms (engine/tools.ts), a hero moved without a step, a beast's bite, bones underfoot.

import type { ToolType } from '../../engine/types';
import type { BurstKind } from '../types';
import type { Handlers } from './context';
import { TEXT } from './context';

/** What each tool sounds like, and the burst on it. */
const SHOW: Record<ToolType, { sound: string; burst?: BurstKind; shake?: number }> = {
  gong: { sound: 'gong', burst: 'dust', shake: 0.12 },
  oil_jar: { sound: 'pour', burst: 'dust' },
  mirror: { sound: 'kindle', burst: 'flare' },
  spring: { sound: 'heal', burst: 'mend' },
  mana_crystal: { sound: 'seal', burst: 'dispel' },
  valve: { sound: 'steam', burst: 'mist', shake: 0.08 },
  bookstand: { sound: 'gloom', burst: 'omen' },
  grindstone: { sound: 'whet', burst: 'sparkle' },
  beast_pen: { sound: 'gate', burst: 'dust' },
  offering: { sound: 'coins', burst: 'shaft' },
  ballista: { sound: 'ballista', burst: 'dust', shake: 0.18 },
  coffin: { sound: 'scrape', burst: 'dust' },
  bell_rope: { sound: 'gong', burst: 'dispel' },
  ladder: { sound: 'rope' },
};

export const tools = {
  tool: async (e, cx) => {
    const { world, hooks, sh, speed, explored, pause, heroWorks, refreshVision } = cx;
    const at = world.pieceTile(e.id);
    if (cx.i === 0) await heroWorks(at);
    const show = SHOW[e.tool];
    cx.mirror(e);
    hooks.sound(show.sound);
    if (at && show.burst) world.fx.burst(show.burst, world.chest(at));
    if (show.shake) world.shake(show.shake);
    world.workTool(e.id);
    const w = cx.b.w;
    const tiles = (e.tiles ?? []).map((i): [number, number] => [i % w, Math.floor(i / w)]);
    if (e.tool === 'mirror' || e.tool === 'bookstand') {
      // what it shows is explored: the fog lifts there
      for (let i = 0; i < sh.explored.length; i++) if (sh.explored[i]) explored[i] = 1;
      if (e.tool === 'mirror') world.frameTiles(tiles);
      refreshVision();
      await pause(0.5);
    } else if (e.tool === 'valve' || e.tool === 'ballista') {
      world.frameTiles(tiles);
      if (e.dice?.length) await hooks.dice(e.dice.map((face) => ({ kind: 'rune' as const, face, side: 'hero' as const })));
      for (const tile of tiles) {
        world.fx.burst(e.tool === 'valve' ? 'mist' : 'dust', world.chest(tile));
        await world.wait(0.07 * speed);
      }
    } else if (e.tool === 'offering' && e.n) world.floatText(world.head(`hero:${e.hero}`), `-${e.n}`, TEXT.gold);
    await pause(0.35);
  },

  shift: async (e, cx) => {
    const { world, hooks, speed, pause, refreshVision } = cx;
    const key = `hero:${e.hero}` as const;
    const far = e.how === 'whirl' || e.how === 'climb';
    hooks.sound(e.how === 'slide' ? 'slide' : e.how === 'pull' ? 'gate' : e.how === 'climb' ? 'rope' : 'chill');
    if (e.how === 'whirl') world.fx.burst('mist', world.chest(key));
    cx.mirror(e);
    await world.slide(key, e.x, e.y, (far ? 0.12 : 0.3) * speed);
    refreshVision();
    if (far) world.fx.burst(e.how === 'whirl' ? 'mist' : 'dust', world.chest(key));
    await pause(far ? 0.3 : 0.1);
  },

  crack: async (e, cx) => {
    cx.hooks.sound('boneCrack');
    cx.world.fx.burst('dust', cx.world.chest(`hero:${e.hero}`));
    await cx.pause(0.2);
  },

  maul: async (e, cx) => {
    const { world, hooks, pause } = cx;
    const key = `monster:${e.target}` as const;
    const at = world.tileOf(key);
    if (at) world.face(`monster:${e.id}`, at[0], at[1]);
    await cx.strike(`monster:${e.id}`, 'attack');
    hooks.sound('hit');
    cx.mirror(e);
    if (e.damage) {
      world.anim(key, 'hit');
      world.floatText(world.head(key), `-${e.damage}`, TEXT.damage);
    }
    await pause(0.25);
  },
} satisfies Partial<Handlers>;
