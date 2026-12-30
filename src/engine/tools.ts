// The tools of a dungeon's rooms: what a hero may work, and what each does (content/pieces.ts TOOL has the numbers).

import { MONSTERS } from '../content/monsters';
import { TOOL } from '../content/pieces';
import { cheb, dirBetween } from './board';
import { damageMonster, heal, strikeTiles } from './combat';
import { monsterActor, type Ctx } from './ctx';
import { countBlocks, countHits, rollRunes } from './dice';
import { hold } from './hold';
import { gatherAt, placeLoot } from './loot';
import { refill } from './mana';
import { costed, stepsTo } from './path';
import { boardOfState, companionAt, heroAt, isUndead, monsterAt, monsterWalkBonus, moveCost, onBoard, otherLadder, pieceById, pinned, standable, terrainRule, touching } from './queries';
import { next } from './rng';
import { nearestFree, spawnNear } from './spawn';
import { enterRoom } from './tide';
import { foeDefence } from './traits/passive';
import { calm, lineFrom, longestLine, shift, wakeNear } from './trapWays';
import type { GameEvent, GameState, HeroState, MonsterState, PieceState, ToolType } from './types';
import { changeDread, exitTile, setTerrainTiles, stepsFrom, updateVision } from './world';

type Told = Omit<Extract<GameEvent, { t: 'tool' }>, 't' | 'hero' | 'id' | 'tool'>;
/** What a tool does: it says so (`tell`), then does it. An error refuses it, before anything is told. */
type Work = (ctx: Ctx, h: HeroState, p: PieceState, tell: (told?: Told) => void) => string | null;

/** Shows tiles of the map, and what lurks on them. */
function show(ctx: Ctx, tiles: number[]) {
  const lit = new Set(tiles);
  for (const i of tiles) ctx.s.explored[i] = 1;
  for (const m of ctx.s.monsters) if (m.alive && m.lurking && lit.has(m.y * ctx.b.w + m.x)) m.lurking = false;
}

/** What a mirror's light falls on: the nearest room the company has not seen whole; in the open, where there are none, the nearest ground it has not seen. Empty: nothing is left. */
function darkGround(ctx: Ctx, p: PieceState): number[] {
  const { s, b } = ctx;
  if (!b.roomTiles.some((tiles) => tiles.length)) {
    const steps = stepsFrom(ctx, [p], true);
    return [...steps.keys()]
      .filter((i) => steps[i] >= 0 && !s.explored[i])
      .sort((a, c) => steps[a] - steps[c] || a - c)
      .slice(0, TOOL.mirrorTiles);
  }
  let best = 0;
  let near = Infinity;
  b.roomTiles.forEach((tiles, room) => {
    if (room <= 0 || !tiles.some((i) => !s.explored[i])) return;
    const d = Math.min(...tiles.map((i) => cheb(i % b.w, Math.floor(i / b.w), p.x, p.y)));
    if (d >= near) return;
    near = d;
    best = room;
  });
  return best ? b.roomTiles[best] : [];
}

const WORK: Record<ToolType, Work> = {
  gong: (ctx, _h, p, tell) => {
    const woke = wakeNear(ctx, p.x, p.y, TOOL.gongRange);
    tell({ n: woke.length });
    for (const m of ctx.s.monsters) if (woke.includes(m.id)) hold(ctx, m);
    return null;
  },
  oil_jar: (ctx, _h, p, tell) => {
    const { s, b } = ctx;
    p.gone = true;
    const steps = stepsFrom(ctx, [p]);
    const tiles = [...steps.keys()]
      .filter((i) => steps[i] >= 0 && !s.terrain[i] && i !== exitTile(ctx) && standable(s, b, i))
      .sort((a, c) => steps[a] - steps[c] || a - c)
      .slice(0, TOOL.oilTiles);
    tell({ tiles });
    setTerrainTiles(ctx, tiles, 'oil');
    return null;
  },
  mirror: (ctx, _h, p, tell) => {
    const tiles = darkGround(ctx, p);
    if (!tiles.length) return 'err.noDarkRoom';
    show(ctx, tiles);
    tell({ tiles });
    return null;
  },
  spring: (_ctx, h, _p, tell) => {
    tell({ n: heal(h, TOOL.springHeal) });
    return null;
  },
  mana_crystal: (_ctx, h, _p, tell) => {
    tell({ n: refill(h, TOOL.crystalMana) });
    return null;
  },
  valve: (ctx, h, p, tell) => {
    const tiles = steamTiles(ctx.s, p);
    tell({ tiles });
    strikeTiles(ctx, tiles, TOOL.steamDamage, h.id);
    return null;
  },
  bookstand: (ctx, _h, p, tell) => {
    const { b } = ctx;
    const tiles: number[] = [];
    b.region.forEach((r, i) => {
      if (r >= 0 && cheb(i % b.w, Math.floor(i / b.w), p.x, p.y) <= TOOL.bookReach) tiles.push(i);
    });
    show(ctx, tiles);
    tell({ tiles });
    changeDread(ctx, TOOL.bookTide, 'event');
    return null;
  },
  grindstone: (ctx, h, _p, tell) => {
    h.might = TOOL.whetDice;
    tell({ n: TOOL.whetDice });
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'might', amount: TOOL.whetDice });
    return null;
  },
  beast_pen: (ctx, _h, p, tell) => {
    tell();
    const beast = spawnNear(ctx, 'hound', p.x, p.y, 'event');
    if (beast) beast.feral = true;
    return null;
  },
  offering: (ctx, h, _p, tell) => {
    if (h.gold < TOOL.offeringGold) return 'err.offeringGold';
    h.gold -= TOOL.offeringGold;
    ctx.s.blessed = TOOL.offeringWard;
    tell({ n: TOOL.offeringGold });
    bless(ctx);
    return null;
  },
  ballista: (ctx, h, p, tell) => {
    const tiles = boltTiles(ctx.s, h, p);
    const dice = rollRunes(ctx.s, TOOL.ballistaDice);
    tell({ tiles, dice, n: countHits(dice) });
    strikeTiles(ctx, tiles, countHits(dice), h.id);
    return null;
  },
  coffin: (ctx, h, p, tell) => {
    if (next(ctx.s) < TOOL.coffinLuck) {
      tell({ n: TOOL.coffinGold });
      placeLoot(ctx, h.y * ctx.b.w + h.x, TOOL.coffinGold, [], p.id);
      gatherAt(ctx, h, h.x, h.y);
    } else {
      tell({ n: 0 });
      spawnNear(ctx, 'skeleton', p.x, p.y, 'event');
    }
    return null;
  },
  bell_rope: (ctx, _h, _p, tell) => {
    const dead = ctx.s.monsters.filter((m) => m.alive && isUndead(m));
    tell({ n: dead.length });
    for (const m of dead) hold(ctx, m);
    return null;
  },
  ladder: (ctx, h, p, tell) => {
    const to = otherLadder(ctx.s, p);
    const at = to && nearestFree(ctx, to.x, to.y, false, (i) => calm(ctx, i, true));
    if (!at || !touching(ctx.s, ctx.b, at[0], at[1], to.x, to.y)) return 'err.ladderBlocked';
    tell();
    shift(ctx, h, at[0], at[1], 'climb');
    enterRoom(ctx, h, ctx.b.region[at[1] * ctx.b.w + at[0]]);
    // (it stays: the way back)
    p.on = false;
    return null;
  },
};

/** The Offering Stone's blessing, laid on each hero who has less. */
export function bless({ s }: Ctx) {
  if (s.blessed) for (const h of s.heroes) if (onBoard(h)) h.ward = Math.max(h.ward, s.blessed);
}

/** The tiles a ballista's bolt crosses: straight away from whoever looses it. */
export const boltTiles = (s: GameState, h: { x: number; y: number }, p: PieceState): number[] => {
  const d = dirBetween(h.x, h.y, p.x, p.y);
  return d < 0 ? [] : lineFrom({ s, b: boardOfState(s) }, p.x, p.y, d, TOOL.ballistaRange);
};
/** The tiles a valve's steam scalds. */
export const steamTiles = (s: GameState, p: PieceState): number[] => longestLine({ s, b: boardOfState(s) }, p.x, p.y, TOOL.steamReach);

/** A hero works tool `id`. */
export function workTool(ctx: Ctx, h: HeroState, id: string): string | null {
  const p = pieceById(ctx.s, id)!;
  const tool = p.type as ToolType;
  // (spent before it works: what it strikes may be the hero)
  p.on = true;
  const err = WORK[tool](ctx, h, p, (told = {}) => ctx.ev.push({ t: 'tool', hero: h.id, id, tool, ...told }));
  if (err) {
    p.on = false;
    return err;
  }
  h.turn.acted = true;
  updateVision(ctx);
  return null;
}

/**
 * A beast let out of its pen: while a foe is nearer than the nearest hero (and near enough to
 * smell), it goes for that foe and bites: which one, and its walk there. Null: it hunts like any other.
 */
export function feralPrey({ s, b }: Ctx, m: MonsterState): { prey: MonsterState; walk: number[] } | null {
  if (!m.feral) return null;
  const gap = (o: { x: number; y: number }) => Math.abs(o.x - m.x) + Math.abs(o.y - m.y);
  const foes = s.monsters.filter((o) => o !== m && o.alive && !o.feral && !o.lurking && cheb(o.x, o.y, m.x, m.y) <= TOOL.beastSmell).sort((a, c) => gap(a) - gap(c));
  const hero = Math.min(...s.heroes.filter(onBoard).map(gap));
  const way = costed(
    b,
    s.doors,
    m.x,
    m.y,
    (i) => standable(s, b, i) && !terrainRule(s, i).burns && !heroAt(s, i % b.w, Math.floor(i / b.w)) && !companionAt(s, i % b.w, Math.floor(i / b.w)),
    (i) => moveCost(s, i),
    pinned(s, m) ? 0 : MONSTERS[m.type].speed + monsterWalkBonus(s),
    (i) => Boolean(terrainRule(s, i).stops),
  );
  for (const o of foes) {
    if (gap(o) > hero) return null;
    let best = -1;
    for (let i = 0; i < way.dist.length; i++) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const other = monsterAt(s, x, y);
      if (way.dist[i] < 0 || (other && other !== m) || !touching(s, b, x, y, o.x, o.y)) continue;
      if (best < 0 || way.dist[i] < way.dist[best]) best = i;
    }
    if (best >= 0) return { prey: o, walk: stepsTo(way, best) };
  }
  return null;
}

/** It goes there and bites. True when that was its turn. */
export function feralTurn(ctx: Ctx, m: MonsterState): boolean {
  const { s, b } = ctx;
  const hunt = feralPrey(ctx, m);
  if (!hunt) return false;
  const { prey, walk } = hunt;
  for (const i of walk) {
    m.x = i % b.w;
    m.y = Math.floor(i / b.w);
    ctx.ev.push({ t: 'step', who: monsterActor(m.id), x: m.x, y: m.y });
  }
  const hits = countHits(rollRunes(s, m.atk)) - countBlocks(rollRunes(s, foeDefence(s, prey)), 'foe');
  ctx.ev.push({ t: 'maul', id: m.id, target: prey.id, damage: Math.max(0, hits) });
  damageMonster(ctx, prey, hits, null);
  return true;
}
