// Using a potion, a scroll, a wand, an evoker or a missile: its steps, in order. One case a step:
// a new step does not compile until it has one.

import type { FindId } from '../../content/finds/finds';
import type { UseStep } from '../../content/finds/powers';
import { damageMonster, heal, igniteBarrels, resolveAttack } from '../combat';
import { heroActor, monsterActor, type Ctx } from '../ctx';
import { eventful } from '../foeWays';
import { flare, freeze, push } from '../effects';
import { gainXp } from '../growth';
import { passable } from '../los';
import { hazardous, isFree, isUndead, monsterById, onBoard } from '../queries';
import { DX, DY, type HeroState, type MonsterState, type School, type SpellId } from '../types';
import { changeDread, setTerrainTiles, updateVision } from '../world';
import { foesNear, useRule } from './targets';

/** A bolt of a school looks, and burns or freezes, as that school's own bolt spell. */
const BOLT: Partial<Record<School, SpellId>> = { ember: 'cinder_bolt', frost: 'rime_lance', storm: 'chain_lightning' };

const weaken = (ctx: Ctx, m: MonsterState, stat: 'atk' | 'def', n: number) => {
  const down = Math.min(n, m[stat] - (stat === 'atk' ? 1 : 0));
  if (!m.alive || down <= 0) return;
  m[stat] -= down;
  ctx.ev.push({ t: 'findFoe', id: m.id, stat, n: down });
};

/** Drags foe m to a free tile beside hero h. */
function haul(ctx: Ctx, h: HeroState, m: MonsterState) {
  const { s, b } = ctx;
  const gap = (x: number, y: number) => Math.abs(x - m.x) + Math.abs(y - m.y);
  if (Math.abs(h.x - m.x) + Math.abs(h.y - m.y) <= 1) return;
  const at = [0, 1, 2, 3]
    .filter((d) => passable(b, s.doors, h.x, h.y, d))
    .map((d) => [h.x + DX[d], h.y + DY[d]] as const)
    .filter(([x, y]) => isFree(s, b, x, y) && !hazardous(s, y * b.w + x) && !eventful(ctx, x, y))
    .sort((p, q) => gap(...p) - gap(...q))[0];
  if (!at) return;
  [m.x, m.y] = at;
  ctx.ev.push({ t: 'pushed', id: m.id, x: m.x, y: m.y });
}

function run(ctx: Ctx, h: HeroState, step: UseStep, m: MonsterState | undefined, x: number, y: number) {
  const { s, b } = ctx;
  const company = () => s.heroes.filter(onBoard);
  const cure = (o: HeroState, amount: number) => {
    const n = heal(o, amount);
    if (n > 0) ctx.ev.push({ t: 'heal', to: o.id, amount: n, cause: 'item' });
  };
  const ward = (o: HeroState, n: number) => {
    o.ward = Math.max(o.ward, n);
    ctx.ev.push({ t: 'buff', to: o.id, buff: 'ward', amount: n });
  };
  const might = (o: HeroState, n: number) => {
    o.might = Math.max(o.might ?? 0, n);
    ctx.ev.push({ t: 'buff', to: o.id, buff: 'might', amount: n });
  };
  const alive = m?.alive ? m : undefined;
  switch (step[0]) {
    case 'heal':
      return cure(h, step[1]);
    case 'healAll':
      return company().forEach((o) => cure(o, step[1]));
    case 'cure':
      delete h.ails;
      return;
    case 'might':
      return might(h, step[1]);
    case 'mightAll':
      return company().forEach((o) => might(o, step[1]));
    case 'ward':
      return ward(h, step[1]);
    case 'wardAll':
      return company().forEach((o) => ward(o, step[1]));
    case 'move':
      if (h.turn.rolled === null) h.turn.moveBonus += step[1];
      else h.turn.moveLeft += step[1];
      ctx.ev.push({ t: 'buff', to: h.id, buff: 'haste', amount: step[1] });
      return;
    case 'mind':
      h.mind += step[1];
      return;
    case 'veil':
      h.veil = true;
      ctx.ev.push({ t: 'buff', to: h.id, buff: 'veil' });
      return;
    case 'smoke':
      s.smoke.push({ x: h.x, y: h.y, r: step[1], until: s.round });
      ctx.ev.push({ t: 'smoke', x: h.x, y: h.y, r: step[1] });
      return;
    case 'flare':
      return flare(ctx, h);
    case 'tide':
      return changeDread(ctx, step[1], 'oil');
    case 'gold':
      h.gold += step[1];
      return;
    case 'lore':
      return gainXp(ctx, h.id, step[1], 'chest');
    case 'recall':
      h.usedSpells.splice(-step[1], step[1]);
      return;
    case 'draught':
      h.draughts += step[1];
      return;
    case 'cost': {
      const n = Math.min(step[1], h.body - 1);
      if (n <= 0) return;
      h.body -= n;
      ctx.ev.push({ t: 'damage', to: heroActor(h.id), amount: n, cause: 'hazard' });
      return;
    }
    case 'bolt': {
      const spell = step[2] ? BOLT[step[2]] : undefined;
      if (alive) resolveAttack(ctx, heroActor(h.id), monsterActor(alive.id), step[1], spell ? { spell } : { ranged: true });
      return;
    }
    case 'hurt':
      if (alive) damageMonster(ctx, alive, step[1], 'hazard', h.id);
      return;
    case 'drain':
      if (!alive) return;
      damageMonster(ctx, alive, step[1], 'hazard', h.id);
      return cure(h, step[1]);
    case 'freeze':
      if (alive) freeze(ctx, alive);
      return;
    case 'weaken':
      if (alive) weaken(ctx, alive, 'atk', step[1]);
      return;
    case 'rend':
      if (alive) weaken(ctx, alive, 'def', step[1]);
      return;
    case 'shove':
      if (alive) push(ctx, alive, h, step[1]);
      return;
    case 'haul':
      if (alive) haul(ctx, h, alive);
      return;
    case 'betray':
      if (m) for (const o of foesNear(s, m.x, m.y, 1)) if (o !== m) damageMonster(ctx, o, step[1], 'hazard', h.id);
      return;
    case 'hurtAll':
      for (const o of foesNear(s, h.x, h.y, step[2])) damageMonster(ctx, o, step[1], 'hazard', h.id);
      return;
    case 'freezeAll':
      for (const o of foesNear(s, h.x, h.y, step[1])) freeze(ctx, o);
      return;
    case 'cowAll':
      for (const o of foesNear(s, h.x, h.y, step[2])) weaken(ctx, o, 'atk', step[1]);
      return;
    case 'banish':
      for (const o of foesNear(s, h.x, h.y, step[2])) if (isUndead(o)) damageMonster(ctx, o, step[1], 'hazard', h.id, true);
      return;
    case 'blast':
      for (const o of foesNear(s, x, y, step[2])) damageMonster(ctx, o, step[1], 'fire', h.id);
      igniteBarrels(ctx, x, y, step[2], h.id);
      return;
    case 'ground': {
      const exit = ctx.q.exit;
      const tiles: number[] = [];
      for (let ty = y - step[2]; ty <= y + step[2]; ty++)
        for (let tx = x - step[2]; tx <= x + step[2]; tx++) {
          const i = ty * b.w + tx;
          if (tx < 0 || ty < 0 || tx >= b.w || ty >= b.h || b.region[i] < 0 || b.solid[i] || s.terrain[i]) continue;
          if ((exit && exit[0] === tx && exit[1] === ty) || s.heroes.some((o) => onBoard(o) && o.x === tx && o.y === ty)) continue;
          tiles.push(i);
        }
      return setTerrainTiles(ctx, tiles, step[1]);
    }
    case 'blink':
      h.x = x;
      h.y = y;
      ctx.ev.push({ t: 'warp', hero: h.id, x, y });
      return updateVision(ctx);
  }
}

/** The find takes effect (the reducer has checked it may be used, and on what). */
export function useFind(ctx: Ctx, h: HeroState, id: FindId, target: string | undefined, x?: number, y?: number) {
  const { s } = ctx;
  const use = useRule(id)!;
  const pack = h.finds.pack;
  const p = pack.find((o) => o.id === id)!;
  if (use.every) p.ready = s.round + use.every;
  else if (--p.left <= 0) pack.splice(pack.indexOf(p), 1);
  h.turn.acted = true;
  const m = use.aim === 'foe' ? monsterById(s, target!) : undefined;
  ctx.ev.push({ t: 'findUse', hero: h.id, id, ...(use.aim === 'foe' ? { target } : use.aim === 'tile' ? { x, y } : {}) });
  for (const [i, step] of use.steps.entries()) {
    if (s.phase !== 'heroes' || !h.alive) return;
    // a foe already fallen takes no more steps (what turns on those around it still does)
    if (!m || m.alive || step[0] === 'betray') ctx.ev.push({ t: 'findStep', hero: h.id, id, i });
    run(ctx, h, step, m, x ?? h.x, y ?? h.y);
  }
}
