// What the bot does with a hero's action: the first thing worth doing, in this order.

import { BELT_NUMBERS } from '../src/content/items';
import { MONSTERS } from '../src/content/monsters';
import { SPELLS } from '../src/content/spells';
import { canUseFind, findTargets, useRule } from '../src/engine/finds/targets';
import { hasTalent } from '../src/engine/growth';
import { maxMana } from '../src/engine/mana';
import { lineOfSight } from '../src/engine/los';
import {
  activeHero,
  attackTargets,
  barrelBlast,
  beltTargets,
  boardOfState,
  brazierIndex,
  canSearchTraps,
  canSearchTreasure,
  canUse,
  canUseSkill,
  chandelierVictims,
  dreadLevel,
  flaskVictims,
  foesNear,
  glareVictims,
  holyWaterTargets,
  interactables,
  meleeTargets,
  monsterVisible,
  onBoard,
  pieceById,
  pieceTargets,
  poulticeAllies,
  questOf,
  steady,
  visibleOf,
  heroById,
} from '../src/engine/queries';
import { skillTargets } from '../src/engine/skills';
import { canCast, heroSpells, spellTargets } from '../src/engine/spells';
import { boltTiles, steamTiles } from '../src/engine/tools';
import type { GameState, HeroClass, HeroState, MonsterState, PieceType } from '../src/engine/types';
import { worthHolding } from './omens';
import { act, type BotRun } from './run';
import { heldWarden, openSidequests, relicSearch, vaultChest } from './sidequests';

/** The bot kindles a brazier it touches once dread is at least this. */
const KINDLE_AT = 5;
/** The bot stands guard with an awake foe this near (in squares). */
const GUARD_AT = 12;

/** What the hero to act sees: each try reads this and acts on the game, at most once with success. */
interface Look {
  run: BotRun;
  s: GameState;
  h: HeroState;
  /** What stands within reach to be used. */
  inter: readonly string[];
  /** The last floor's warden left alone while side quests are to do, unless it stands next to the hero. */
  spare?: string;
}

/** One thing to try: true when the hero did it. */
type Try = (look: Look) => boolean;

/** `tries`: what the hero may do; with `sparing`, the last floor's warden is left alone as long as the company is after side quests. */
export function tryAction(run: BotRun, tries = TRIES, sparing = true): boolean {
  const s = run.state;
  const h = activeHero(s);
  const held = sparing ? heldWarden(s) : undefined;
  const look: Look = { run, s, h, inter: interactables(s, h), spare: held && !meleeTargets(s, h).includes(held) ? held.id : undefined };
  return tries.some((t) => t(look));
}

/** A boss, else the foe nearest its end. */
const weakest = (foes: MonsterState[]): MonsterState | undefined => foes.sort((a, c) => Number(c.boss) - Number(a.boss) || a.body - c.body)[0];
/** A boss, else the foe with the most Body left. */
const toughest = (foes: MonsterState[]): MonsterState | undefined => foes.sort((a, c) => Number(c.boss) - Number(a.boss) || c.body - a.body)[0];

/** A friend on the ground, before anything else. */
const helpUp: Try = ({ run, s, inter }) => {
  const fallen = s.heroes.find((x) => x.downed !== undefined && inter.includes(x.id));
  return fallen !== undefined && act(run, { a: 'interact', id: fallen.id });
};

/** What the quest asks for: the prisoner, an altar, the relic, a key. */
const serveGoal: Try = ({ run, s, inter }) => {
  const o = questOf(s).objective;
  const priority = inter.find(
    (id) =>
      id === 'companion' ||
      s.props.some((p) => p.id === id && p.type === 'ward_altar') ||
      (o.kind === 'retrieve' && s.chests.some((c) => c.id === id && c.relic)) ||
      s.chests.some((c) => c.id === id && c.key) ||
      // a delve floor's side quests: the relic's chest, the vault's chest
      (s.sidequests !== undefined && (s.chests.some((c) => c.id === id && c.relic) || vaultChest(s)?.id === id))
  );
  return priority !== undefined && act(run, { a: 'interact', id: priority });
};

/** Where a search finds the secret door shutting the relic's room: searches. */
const searchForRelic: Try = ({ run, s, h }) =>
  !canSearchTraps(s, h) &&
  openSidequests(s).some(([, def]) => {
    const spot = relicSearch(s, def);
    return spot !== null && spot[0] === h.x && spot[1] === h.y && act(run, { a: 'searchTraps' });
  });

/** Prays at a shrine when hurt. */
const pray: Try = ({ run, s, h, inter }) => {
  const shrine = inter.find((id) => s.props.some((p) => p.id === id && p.type === 'shrine'));
  return shrine !== undefined && h.body < h.maxBody && act(run, { a: 'interact', id: shrine });
};

/** Holy water on the master. */
const blessBoss: Try = ({ run, s, h, spare }) => {
  const boss = s.monsters.find((m) => m.alive && m.boss);
  return boss !== undefined && boss.id !== spare && holyWaterTargets(s, h).includes(boss.id) && act(run, { a: 'holyWater', target: boss.id });
};

/** Heals a badly hurt friend. */
const healFriend: Try = ({ run, s, h }) => {
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id) || !SPELLS[sp.id].heal) continue;
    const hurt = s.heroes.filter((x) => onBoard(x) && x.body <= x.maxBody / 2);
    if (!hurt.length) continue;
    const targets = spellTargets(s, h, sp.id);
    const t = hurt.find((x) => targets.includes(x.id));
    if (t && act(run, { a: 'cast', spell: sp.id, target: sp.target === 'self' ? undefined : t.id })) return true;
  }
  return false;
};

/** A poultice on badly hurt friends, glare powder in two faces or more, warding salt when cornered. */
const useItems: Try = ({ run, s, h }) => {
  if (!canUse(s, h, 'poultice') && poulticeAllies(s, h).some((x) => x.body <= x.maxBody / 2) && act(run, { a: 'use', item: 'poultice' })) return true;
  if (!canUse(s, h, 'glare_powder') && glareVictims(s, h).filter((m) => worthHolding(s, m)).length >= 2 && act(run, { a: 'use', item: 'glare_powder' })) return true;
  if (!canUse(s, h, 'warding_salt') && meleeTargets(s, h).length >= 2 && h.body <= h.maxBody / 2 && act(run, { a: 'use', item: 'warding_salt' })) return true;
  return false;
};

/** A barrel that blows up two foes or more and no hero; a chandelier brought down on two foes or more. */
const blowUp: Try = ({ run, s, h, inter }) => {
  for (const id of pieceTargets(s, h)) {
    const blast = barrelBlast(s, id);
    if (blast.monsters.length >= 2 && !blast.heroes.length && act(run, { a: 'attack', target: id })) return true;
  }
  for (const id of inter) {
    if (pieceById(s, id)?.type !== 'chandelier') continue;
    const v = chandelierVictims(s, id);
    if (v.monsters.length >= 2 && !v.heroes.length && act(run, { a: 'interact', id })) return true;
  }
  return false;
};

/** The room's tools: a drink when hurt or dry, the others where they do the company good. */
const workTools: Try = ({ run, s, h, inter }) => {
  const awake = s.monsters.some((m) => m.alive && m.aware && monsterVisible(s, visibleOf(s), m));
  for (const id of inter) {
    const p = pieceById(s, id);
    if (!p) continue;
    const strikes = p.type === 'valve' ? steamTiles(s, p) : p.type === 'ballista' ? boltTiles(s, h, p) : [];
    const w = boardOfState(s).w;
    const on = (o: { x: number; y: number }) => strikes.includes(o.y * w + o.x);
    const worth: Partial<Record<PieceType, boolean>> = {
      spring: h.body <= h.maxBody - 2,
      mana_crystal: maxMana(h) - h.mana >= 3,
      grindstone: awake,
      offering: h.gold >= 150,
      coffin: !awake && h.body > 2,
      bell_rope: s.monsters.filter((m) => m.alive && m.aware && MONSTERS[m.type].undead).length >= 2,
      valve: !s.heroes.some((o) => onBoard(o) && on(o)) && s.monsters.some((m) => m.alive && on(m)),
      ballista: !s.heroes.some((o) => onBoard(o) && on(o)) && s.monsters.some((m) => m.alive && on(m)),
    };
    if (worth[p.type] && act(run, { a: 'interact', id })) return true;
  }
  return false;
};

/** A fire flask where it burns two foes or more. */
const throwFlask: Try = ({ run, s, h, spare }) => {
  if (canUse(s, h, 'fire_flask')) return false;
  const b = boardOfState(s);
  const vis = visibleOf(s);
  let best = -1;
  let most = 1;
  for (const key of beltTargets(s, h, 'fire_flask')) {
    const i = Number(key);
    const n = flaskVictims(s, i % b.w, Math.floor(i / b.w)).filter((m) => vis[m.y * b.w + m.x]).length;
    if (n > most && fireSafe(s, i % b.w, Math.floor(i / b.w), BELT_NUMBERS.flaskRadius) && !flaskVictims(s, i % b.w, Math.floor(i / b.w)).some((m) => m.id === spare)) {
      most = n;
      best = i;
    }
  }
  return best >= 0 && act(run, { a: 'use', item: 'fire_flask', x: best % b.w, y: Math.floor(best / b.w) });
};

/** The foes the hero may shoot (or strike). */
const shots = ({ s, h, spare }: Look) => attackTargets(s, h).filter((m) => m.id !== spare);

/** The class skill, once a quest: it costs no action, so the hero goes on. */
const useSkill: Try = ({ run, s, h, spare }) => {
  if (!canUseSkill(s, h)) return false;
  const melee = meleeTargets(s, h);
  if (h.cls === 'sellsword' && (melee.some((m) => m.body >= 2 || m.boss) || melee.length >= 2)) act(run, { a: 'skill' });
  else if (h.cls === 'ranger') {
    const t = s.monsters.filter((m) => m.id !== spare && !MONSTERS[m.type].ranged && !steady(s, m) && (m.boss || m.body >= 3) && skillTargets(s, h).includes(m.id)).sort((a, c) => Number(c.boss) - Number(a.boss) || c.atk - a.atk)[0];
    if (t) act(run, { a: 'skill', target: t.id });
  } else if (h.cls === 'arcanist') stepAway(run, h);
  else if (h.cls === 'runesmith' && (h.webbed !== undefined || melee.length >= 2 || melee.some((m) => m.boss) || h.body <= h.maxBody * 0.5)) act(run, { a: 'skill' });
  return false;
};

/** Strikes a foe next to the hero. */
const strike: Try = ({ run, s, h }) => {
  const m = weakest(meleeTargets(s, h));
  return m !== undefined && act(run, { a: 'attack', target: m.id });
};

/** Breaks a cultist's ritual, or a boss's announced move: an arrow, else a bolt. */
const breakRitual: Try = (look) => {
  const { run, s, h } = look;
  const rites = s.monsters.filter((m) => m.alive && (m.ritual !== undefined || m.omen !== undefined));
  if (!rites.length) return false;
  const t = shots(look).find((m) => rites.includes(m));
  if (t && act(run, { a: 'attack', target: t.id })) return true;
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id) || SPELLS[sp.id].target !== 'foe' || !SPELLS[sp.id].dice) continue;
    const r = rites.find((m) => spellTargets(s, h, sp.id).includes(m.id));
    if (r && act(run, { a: 'cast', spell: sp.id, target: r.id })) return true;
  }
  return false;
};

/** Lights the braziers of a side quest's vault; pushes the Ash Tide back when it runs high, with a brazier or lantern oil. */
const light: Try = ({ run, s, h, inter }) => {
  const vaultBrazier = inter.find((id) => questOf(s).sidequests?.some((sq) => sq.braziers?.includes(id)));
  if (vaultBrazier && act(run, { a: 'interact', id: vaultBrazier })) return true;
  const brazier = inter.find((id) => brazierIndex(s, id) >= 0);
  if (brazier && s.dread >= KINDLE_AT && act(run, { a: 'interact', id: brazier })) return true;
  if (dreadLevel(s) >= 2 && !canUse(s, h, 'lantern_oil') && act(run, { a: 'use', item: 'lantern_oil' })) return true;
  return false;
};

/** The spells that spread round the caster, on two foes or more; a rally with a friend and a foe in sight. */
const spreadSpell: Try = ({ run, s, h, spare }) => {
  for (const sp of heroSpells(h)) {
    if (sp.target !== 'self' || sp.heal || canCast(s, h, sp.id)) continue;
    const foes = foesNear(s, h.x, h.y, sp.radius ?? Infinity).filter((m) => !sp.mindSave || worthHolding(s, m));
    if (sp.radius && foes.length >= 2 && !foes.some((m) => m.id === spare) && act(run, { a: 'cast', spell: sp.id })) return true;
    if (sp.id === 'rallying_blaze' && foes.length && s.heroes.filter(onBoard).length >= 2 && act(run, { a: 'cast', spell: sp.id })) return true;
  }
  return false;
};

/** An attack spell at the toughest foe in sight, or on a tile with foes in the blast. */
const castAtFoe: Try = ({ run, s, h, spare }) => {
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id)) continue;
    const def = SPELLS[sp.id];
    if (def.target === 'foe') {
      const ids = spellTargets(s, h, sp.id);
      const t = toughest(s.monsters.filter((m) => ids.includes(m.id) && m.id !== spare && (!def.mindSave || worthHolding(s, m))));
      if (t && (t.body >= 2 || t.boss) && (!def.rend || t.def >= 3) && act(run, { a: 'cast', spell: sp.id, target: t.id })) return true;
    }
    if (def.target === 'tile' && !def.leap) {
      const b = boardOfState(s);
      const vis = visibleOf(s);
      const r = def.radius ?? 0;
      // a tile with a foe in the blast and no barrel that would burn a hero
      const tiles = spellTargets(s, h, sp.id).filter((k) => {
        const x = Number(k) % b.w;
        const y = Math.floor(Number(k) / b.w);
        const near = (m: MonsterState) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= r;
        return s.monsters.some((m) => monsterVisible(s, vis, m) && near(m)) && fireSafe(s, x, y, r) && !s.monsters.some((m) => m.id === spare && near(m));
      });
      if (tiles.length) {
        const i = Number(tiles[0]);
        if (act(run, { a: 'cast', spell: sp.id, x: i % b.w, y: Math.floor(i / b.w) })) return true;
      }
    }
  }
  return false;
};

/** Shoots. */
const shoot: Try = (look) => {
  const m = weakest(shots(look));
  return m !== undefined && act(look.run, { a: 'attack', target: m.id });
};

/** An ember scroll at a foe nothing else reaches; a snare net on the toughest foe in sight; a bull tonic while the foes are still coming. */
const spendItems: Try = ({ run, s, h, spare }) => {
  if (!canUse(s, h, 'ember_scroll')) {
    const ids = beltTargets(s, h, 'ember_scroll');
    const t = toughest(s.monsters.filter((m) => ids.includes(m.id) && m.id !== spare));
    if (t && act(run, { a: 'use', item: 'ember_scroll', target: t.id })) return true;
  }
  if (!canUse(s, h, 'snare_net')) {
    const ids = beltTargets(s, h, 'snare_net');
    const t = s.monsters.filter((m) => ids.includes(m.id) && worthHolding(s, m)).sort((a, c) => c.body - a.body)[0];
    if (t && t.body >= 3 && act(run, { a: 'use', item: 'snare_net', target: t.id })) return true;
  }
  if (!canUse(s, h, 'bull_tonic') && s.monsters.some((m) => monsterVisible(s, visibleOf(s), m)) && act(run, { a: 'use', item: 'bull_tonic' })) return true;
  return false;
};

/** With nothing better done and a foe near enough to come: stands guard, which ends the hero's turn. */
export function standGuard(run: BotRun): boolean {
  const s = run.state;
  if (s.phase !== 'heroes') return false;
  const h = activeHero(s);
  if (h.turn.acted || s.collapse) return false;
  const spare = heldWarden(s)?.id;
  const vis = visibleOf(s);
  const coming = s.monsters.some((m) => m.id !== spare && m.aware && monsterVisible(s, vis, m) && Math.abs(m.x - h.x) + Math.abs(m.y - h.y) <= GUARD_AT);
  return coming && act(run, { a: 'guard' });
}

/** Opens a chest, or searches the room. */
const search: Try = ({ run, s, h, inter }) => {
  const chest = inter.find((id) => s.chests.some((c) => c.id === id));
  // a Deep Vaults chest may hide a heavier trap: only with Body to spare
  const kinded = s.chests.some((c) => c.id === chest && c.kind);
  if (chest && h.body > (kinded ? 3 : 2) && act(run, { a: 'interact', id: chest })) return true;
  return !canSearchTreasure(s, h) && act(run, { a: 'searchTreasure' });
};

/** Uses a find that helps now. */
const useFind: Try = ({ run, s, h }) => {
  if (!h.finds.pack.length) return false;
  const vis = visibleOf(s);
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  const hurt = s.heroes.filter((o) => onBoard(o) && o.body <= o.maxBody / 2).length;
  for (const p of h.finds.pack) {
    const rule = useRule(p.id);
    if (!rule || canUseFind(s, h, p.id)) continue;
    const does = (k: string) => rule.steps.some((st) => st[0] === k);
    if (rule.aim === 'self') {
      const good =
        (does('heal') && h.body <= h.maxBody - 3) ||
        (does('healAll') && hurt >= 2) ||
        (does('cure') && Object.keys(h.ails ?? {}).length > 0) ||
        (foes.length >= 2 && ['hurtAll', 'freezeAll', 'cowAll', 'wardAll', 'mightAll', 'banish', 'ward', 'might'].some(does) && !does('cost')) ||
        does('gold') ||
        (does('lore') && !foes.length) ||
        (does('manaAll') && s.heroes.some((o) => onBoard(o) && maxMana(o) - o.mana >= 3)) ||
        (does('tide') && s.dread >= 6);
      if (good && act(run, { a: 'useFind', find: p.id })) return true;
    } else if (foes.length && !does('blink')) {
      const w = boardOfState(s).w;
      const targets = findTargets(s, h, p.id);
      const foe = foes.filter((m) => targets.includes(rule.aim === 'foe' ? m.id : String(m.y * w + m.x))).sort((a, b) => b.body - a.body)[0];
      // a charge is kept for a foe worth it; an evoker only rests
      if (foe && (foe.body >= 2 || rule.every) && act(run, { a: 'useFind', find: p.id, ...(rule.aim === 'foe' ? { target: foe.id } : { x: foe.x, y: foe.y }) })) return true;
    }
  }
  return false;
};

/** With foes in sight, a mana potion for a caster who cannot pay for most spells: the hero, or one next to them. An action is not spent. */
export function drinkMana(run: BotRun, id: HeroClass) {
  const s = run.state;
  const vis = visibleOf(s);
  if (!s.monsters.some((m) => monsterVisible(s, vis, m))) return;
  for (const item of ['mana_vial', 'mana_elixir'] as const) {
    const h = heroById(run.state, id);
    if (canUse(run.state, h, item)) continue;
    const dry = beltTargets(run.state, h, item).find((o) => heroById(run.state, o as HeroClass).mana < 3);
    if (dry && act(run, { a: 'use', item, target: dry })) return;
  }
}

/** An arcanist in reach of a blade vanishes to the tile farthest from every foe. */
function stepAway(run: BotRun, h: HeroState) {
  const s = run.state;
  // (once a quest: for a tight spot; an Ash Walker's comes back)
  if (!meleeTargets(s, h).length || (!hasTalent(h, 'ash_walker') && h.body > h.maxBody / 2 && meleeTargets(s, h).length < 2)) return;
  const { w } = boardOfState(s);
  const vis = visibleOf(s);
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  const far = (i: number) => Math.min(...foes.map((m) => Math.abs(m.x - (i % w)) + Math.abs(m.y - Math.floor(i / w))));
  const to = skillTargets(s, h).map(Number).sort((a, c) => far(c) - far(a))[0];
  if (to !== undefined && far(to) > 2) act(run, { a: 'skill', x: to % w, y: Math.floor(to / w) });
}

/** Fire landing on (x, y) with this radius sets off no barrel whose blast would reach a hero. */
function fireSafe(s: GameState, x: number, y: number, r: number): boolean {
  const b = boardOfState(s);
  return s.pieces.every(
    (p) =>
      p.type !== 'barrel' ||
      p.gone ||
      Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > r ||
      !lineOfSight(b, s.doors, x, y, p.x, p.y) ||
      !barrelBlast(s, p.id).heroes.length
  );
}

/** In order of worth. */
const TRIES: readonly Try[] = [
  useFind,
  helpUp,
  serveGoal,
  searchForRelic,
  pray,
  blessBoss,
  healFriend,
  useItems,
  blowUp,
  workTools,
  throwFlask,
  useSkill,
  strike,
  breakRitual,
  light,
  spreadSpell,
  castAtFoe,
  shoot,
  spendItems,
  search,
];

/** What a companion does beside players: it helps and fights. The chests, the tools, the quest's own things are left to the players. */
export const HELPS: readonly Try[] = [helpUp, healFriend];
export const FIGHTS: readonly Try[] = [useFind, helpUp, blessBoss, healFriend, useItems, blowUp, throwFlask, useSkill, strike, breakRitual, spreadSpell, castAtFoe, shoot, spendItems];
