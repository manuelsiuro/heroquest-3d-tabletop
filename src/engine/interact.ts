// What the things of a room do when a hero uses them: the fallen, chests, altars, braziers, the prisoner, levers...

import { DREAD } from '../content/dread';
import { ROOM } from '../content/events';
import { PIECE } from '../content/pieces';
import { openChest } from './chests';
import { heal, slay, strikeTiles } from './combat';
import type { Ctx } from './ctx';
import { workSwitch } from './doors';
import { helpUp } from './downed';
import { refill } from './mana';
import { holdingWin, win } from './outcome';
import { chandelierTiles, heroById, InteractKind, onBoard, pieceById, sealProgress, statueDestination } from './queries';
import { brazierLit } from './sidequest';
import { kindleBrazier } from './tide';
import { HeroClass, HeroState, TOOL_TYPES, type ToolType } from './types';
import { workTool } from './tools';
import { changeDread, setTerrainTiles, updateVision } from './world';
import { fireTriggers } from './rounds';

type Use = (ctx: Ctx, h: HeroState, id: string) => string | null;

/** A rune stone or a hidden sconce: it opens the sealed door it belongs to. */
const turnSwitch: Use = (ctx, h, id) => {
  workSwitch(ctx, h, pieceById(ctx.s, id)!);
  return null;
};

/** What using each kind of thing does (`id`: an interactTargets id the hero may use). An error refuses it. */
export const INTERACT: Record<InteractKind, Use> = {
  fallen: (ctx, h, id) => {
    if (!helpUp(ctx, h, heroById(ctx.s, id as HeroClass))) return 'err.cannotInteract';
    h.turn.acted = true;
    return null;
  },
  chest: (ctx, h, id) => {
    openChest(ctx, h, ctx.s.chests.find((c) => c.id === id)!);
    return null;
  },
  altar: (ctx, h, id) => {
    const prop = ctx.s.props.find((p) => p.id === id)!;
    h.turn.acted = true;
    prop.sealed = true;
    const { sealed, total } = sealProgress(ctx.s);
    ctx.ev.push({ t: 'seal', hero: h.id, id: prop.id, sealed, total });
    changeDread(ctx, DREAD.seal, 'seal');
    fireTriggers(ctx, (w) => w.kind === 'sealed' && w.count === sealed);
    if (ctx.q.objective.kind === 'seal' && sealed === total) win(ctx);
    return null;
  },
  shrine: (ctx, h, id) => {
    // a prayed shrine is marked sealed: it heals, lowers Dread, and gives a caster mana, or anyone their spent class skill
    const prop = ctx.s.props.find((p) => p.id === id)!;
    h.turn.acted = true;
    prop.sealed = true;
    const mana = refill(h, ROOM.shrineMana);
    const restored = !mana && h.usedSkill;
    if (restored) h.usedSkill = false;
    ctx.ev.push({ t: 'pray', hero: h.id, id: prop.id, heal: heal(h, ROOM.shrineHeal), ...(mana ? { mana } : {}), ...(restored ? { restored: 'skill' } : {}) });
    changeDread(ctx, DREAD.shrine, 'shrine');
    return null;
  },
  brazier: (ctx, h, id) => {
    h.turn.acted = true;
    kindleBrazier(ctx, h, id);
    if (ctx.s.sidequests) brazierLit(ctx, h, id);
    return null;
  },
  companion: (ctx, h) => {
    const c = ctx.s.companion!;
    h.turn.acted = true;
    ctx.ev.push({ t: c.freed ? 'lead' : 'free', hero: h.id });
    c.freed = true;
    c.leader = h.id;
    return null;
  },
  lever: (ctx, h, id) => {
    const { s } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    p.on = !p.on;
    const door = s.doors.find((d) => d.id === p.door);
    ctx.ev.push({ t: 'lever', id: p.id, on: p.on });
    if (door) {
      door.open = p.on;
      ctx.ev.push({ t: 'gate', id: door.id, open: door.open });
    }
    updateVision(ctx);
    return null;
  },
  statue: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    const to = statueDestination(s, p, h)!;
    p.x = to.x;
    p.y = to.y;
    if (to.filled) {
      p.gone = true;
      ctx.ev.push({ t: 'shove', id: p.id, x: to.x, y: to.y, filled: true });
      setTerrainTiles(ctx, [to.y * b.w + to.x], 'rubble');
    } else {
      ctx.ev.push({ t: 'shove', id: p.id, x: to.x, y: to.y });
    }
    return null;
  },
  chandelier: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    h.turn.acted = true;
    p.gone = true;
    ctx.ev.push({ t: 'chandelier', id: p.id, x: p.x, y: p.y });
    strikeTiles(ctx, chandelierTiles(s, p).map(([x, y]) => y * b.w + x), PIECE.chandelierDamage, h.id);
    return null;
  },
  ...(Object.fromEntries(TOOL_TYPES.map((t) => [t, workTool])) as Record<ToolType, Use>),
  runestone: turnSwitch,
  sconce: turnSwitch,
  bridge: (ctx, h, id) => {
    const { s, b } = ctx;
    const p = pieceById(s, id)!;
    const tiles = p.tiles ?? [];
    const on = (o: { x: number; y: number }) => tiles.includes(o.y * b.w + o.x);
    const comp = s.companion;
    // never with anyone (or the dropped relic) on it: refused, so the hero may still act
    if (s.heroes.some((o) => onBoard(o) && on(o)) || (comp && !comp.escaped && on(comp)) || s.dropped.some(on)) return 'err.onBridge';
    h.turn.acted = true;
    p.gone = true;
    ctx.ev.push({ t: 'cut', id: p.id, tiles: tiles.slice() });
    setTerrainTiles(ctx, tiles, 'chasm');
    s.bones = s.bones.filter((o) => !on(o));
    holdingWin(ctx, () => {
      for (const m of s.monsters) {
        if (!m.alive || !on(m)) continue;
        ctx.ev.push({ t: 'fall', id: m.id });
        slay(ctx, m, h.id, false);
      }
    });
    s.loot = s.loot.filter((l) => !on(l));
    updateVision(ctx);
    return null;
  },
};
