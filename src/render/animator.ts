// Plays one batch of engine events on the World as timed animations, with
// sound and dice. A shadow copy of the previous state is advanced event by
// event, so the fog of war and monster sightings unfold step by step.

import * as THREE from 'three';
import { boardOf } from '../engine/board';
import { computeVisible } from '../engine/los';
import { HERO_ORDER, type Actor, type GameEvent, type GameState, type HeroClass, type MonsterType, type WeaponId } from '../engine/types';
import { chandelierTiles, monsterVisible, terrainCode } from '../engine/queries';
import { questById } from '../content/quests';
import { SPELLS } from '../content/spells';
import { countBlocks, countHits } from '../engine/dice';
import type { FigureKey, World } from './scene/world';
import type { SpellVisual } from './types';
import type { DieSpec } from './dice3d';
import { t } from '../i18n';

export type DiceRequest = DieSpec[];

/** The dice that counted in a roll (indices into the request) and what the attack came to. */
export interface DiceHighlight {
  hits: number[];
  blocks: number[];
  damage?: number;
  crit?: boolean;
}

export interface AnimHooks {
  sound(name: string): void;
  /** Rolls the 3D dice; resolves when they settle. `highlight` marks counted dice. */
  dice(req: DiceRequest, highlight?: DiceHighlight): Promise<void>;
  banner(text: string, tone: 'info' | 'danger' | 'victory'): Promise<void>;
  /** Called as each event starts playing (chronicle, coach). */
  event?(e: GameEvent): void;
}

export interface AnimOptions {
  fast: boolean;
  reducedMotion: boolean;
}

const keyOf = (a: Actor): FigureKey =>
  a.kind === 'hero' ? `hero:${a.id}` : a.kind === 'monster' ? `monster:${a.id}` : 'companion';

const SIDE = (a: Actor): 'hero' | 'foe' => (a.kind === 'monster' ? 'foe' : 'hero');

/** Float-text colours. */
const TEXT = {
  damage: '#ff5a4a',
  heal: '#8fe39a',
  gold: '#ffd27a',
  item: '#ffe2a0',
  nothing: '#c8c0b0',
  alert: '#ff6a4a',
  blocked: '#b9d3ff',
  crit: '#ffd04a',
  streak: '#ff9a3a',
  buff: '#cfe3ff',
  resisted: '#cfc4ff',
  cleave: '#ffb347',
  tide: '#ff8a5a',
  bloodstone: '#ff6a7a',
  drain: '#ff5a6a',
  sigil: '#cfe4ff',
} as const;

/** What a ranged hero shoots, by weapon (the ranger's built-in bow and any other weapon shoot arrows). */
const WEAPON_SHOT: Partial<Record<WeaponId, 'arrow' | 'bolt'>> = { crossbow: 'bolt' };
/** What a ranged monster shoots, by kind (ash darts unless listed). */
const MONSTER_SHOT: Partial<Record<MonsterType, 'arrow' | 'bolt' | 'ash'>> = {};

/** Spells that jolt the camera as they land, and how hard. */
const SPELL_SHAKE: Partial<Record<SpellVisual, number>> = { ember_burst: 0.08, cinder_bolt: 0.08, chain_lightning: 0.08 };

/** The figure of a cast's target id: heroes are keyed by their class, every other id is a monster's. */
const figureOf = (id: string): FigureKey => ((HERO_ORDER as readonly string[]).includes(id) ? `hero:${id}` : `monster:${id}`);

export async function animate(
  world: World,
  prev: GameState,
  next: GameState,
  events: GameEvent[],
  hooks: AnimHooks,
  o: AnimOptions
) {
  const q = questById(prev.questId);
  const b = boardOf(q);
  const sh: GameState = structuredClone(prev);
  const speed = o.fast ? 0.55 : 1;
  const stepDur = (o.reducedMotion ? 0.12 : 0.2) * speed;
  const pause = (s: number) => world.wait(s * speed);
  const explored = Uint8Array.from(sh.explored);
  /** An ember scroll just burnt: the next spell attack plays its own bolt (no cast event comes before it). */
  let scrollBolt = false;
  /** Monsters that fell into a chasm: their death plays no second animation. */
  const fallen = new Set<string>();
  /** A room's ambush was announced: the monster that follows drops in from above. */
  let ambushRoom = false;
  /** Tiles cracked by the collapse, this batch or before (their fall plays as slabs dropping away). */
  const prevCracks = new Set<number>(prev.cracks ?? []);
  /** Stones just fell: the rubble they leave settles quietly (the crash was the sound). */
  let masonryFell = false;
  /** The hero the last monster blow landed on (a vampiric elite drinks from them). */
  let lastWounded: FigureKey | null = null;
  /** Where the last chain lightning struck since its cast: its next attack is the jump from there. */
  let chainFrom: THREE.Vector3 | null = null;
  /** The active hero turns to a piece and works it (a pull, a push, a cut, a shot). */
  const heroWorks = async (tile: [number, number] | null, shotAt?: number) => {
    const shot = shotAt !== undefined;
    if (sh.phase !== 'heroes' || !tile) return;
    const hero = `hero:${sh.active}`;
    const at = world.tileOf(hero);
    if (!at) return;
    world.face(hero, tile[0], tile[1]);
    const far = Math.max(Math.abs(at[0] - tile[0]), Math.abs(at[1] - tile[1])) > 1;
    const d = world.anim(hero, shot && far ? 'shoot' : 'attack');
    await pause(d * 0.45);
    if (shot && far) {
      hooks.sound('bow');
      const flight = world.fx.bolt('arrow', world.chest(hero), world.chest(tile).setY(shotAt));
      await pause(flight * 0.9);
    } else hooks.sound('swing');
  };
  /** Float texts stacked over one figure in this batch rise from a little higher each time. */
  const nameAt = (key: string, row: number) => world.head(key).add(new THREE.Vector3(0, row * 0.42, 0));
  /** A hero's kill streak: embers swirl round them and the count rises over their head. */
  const killStreak = (by: HeroClass | undefined, n: number | undefined) => {
    if (!by || !n) return;
    const hero = `hero:${by}`;
    world.fx.burst('ember', world.chest(hero));
    world.floatText(nameAt(hero, 1), t('fx.streak', { n }), TEXT.streak, true, { stroke: '#5a1404', dur: 1.8 });
    hooks.sound('cleave');
  };
  /** Board tile indices as [x, y]. */
  const tilesXY = (tiles: number[]) => tiles.map((i) => [i % b.w, Math.floor(i / b.w)] as [number, number]);

  const refreshVision = () => {
    const vis = computeVisible(b, sh);
    for (let i = 0; i < vis.length; i++) if (vis[i]) explored[i] = 1;
    world.setFog(vis, explored);
    for (const m of sh.monsters) {
      if (!m.alive) continue;
      const key = `monster:${m.id}`;
      if (!world.has(key)) {
        const nm = next.monsters.find((x) => x.id === m.id);
        if (nm) world.addMonster(nm, false);
      }
      world.setShown(key, monsterVisible(sh, vis, m));
    }
    if (sh.companion && world.has('companion'))
      world.setShown('companion', !sh.companion.escaped && Boolean(vis[sh.companion.y * b.w + sh.companion.x] || sh.companion.freed));
    return vis;
  };

  const setPos = (a: Actor, x: number, y: number) => {
    if (a.kind === 'hero') {
      const h = sh.heroes.find((hh) => hh.id === a.id)!;
      h.x = x;
      h.y = y;
    } else if (a.kind === 'monster') {
      const m = sh.monsters.find((mm) => mm.id === a.id);
      if (m) {
        m.x = x;
        m.y = y;
      }
    } else if (sh.companion) {
      sh.companion.x = x;
      sh.companion.y = y;
    }
  };

  /** What a ranged attacker shoots. */
  const shotOf = (a: Actor) => {
    if (a.kind === 'hero') {
      const weapon = sh.heroes.find((h) => h.id === a.id)?.equipment.weapon;
      return (weapon && WEAPON_SHOT[weapon]) ?? 'arrow';
    }
    const type = a.kind === 'monster' ? sh.monsters.find((m) => m.id === a.id)?.type : undefined;
    return (type && MONSTER_SHOT[type]) ?? 'ash';
  };

  const spellTo = (e: Extract<GameEvent, { t: 'cast' }>): THREE.Vector3 => {
    if (e.target) return world.chest(figureOf(e.target));
    if (e.x != null && e.y != null) return world.chest([e.x, e.y]);
    return world.chest(`hero:${e.hero}`);
  };

  const showAttackDice = async (e: Extract<GameEvent, { t: 'attack' }>) => {
    const atkSide = SIDE(e.from);
    const defSide = SIDE(e.to);
    const req: DiceRequest = [
      ...e.atk.map((f) => ({ kind: 'rune' as const, face: f, side: atkSide })),
      ...e.def.map((f) => ({ kind: 'rune' as const, face: f, side: defSide })),
    ];
    const hits: number[] = [];
    const blocks: number[] = [];
    e.atk.forEach((f, i) => countHits([f]) && hits.push(i));
    e.def.forEach((f, i) => countBlocks([f], defSide) && blocks.push(e.atk.length + i));
    // blocks only count up to the number of hits
    await hooks.dice(req, { hits, blocks: blocks.slice(0, Math.max(0, hits.length)), damage: e.damage, crit: e.crit });
  };

  for (let i = 0; i < events.length; i++) {
    // the quest was left mid-animation: the World is gone, stop here
    if (!world.alive) return;
    const e = events[i];
    hooks.event?.(e);
    switch (e.t) {
      case 'select':
        sh.active = e.hero;
        world.setActive(`hero:${e.hero}`);
        hooks.sound('select');
        break;

      case 'roll':
        hooks.sound('dice');
        await hooks.dice([{ kind: 'd6', value: e.die }]);
        world.floatText(world.head(`hero:${e.hero}`), `${e.total}`, TEXT.gold);
        break;

      case 'step': {
        // a run of steps by the same figure plays as one walk
        const key = keyOf(e.who);
        let j = i;
        while (j < events.length) {
          const s = events[j];
          if (s.t !== 'step' || keyOf(s.who) !== key) {
            // the companion's step is interleaved with its leader's: let it ride along
            if (s.t === 'step' && s.who.kind === 'companion' && e.who.kind === 'hero') {
              setPos(s.who, s.x, s.y);
              void world.stepTo('companion', s.x, s.y, stepDur);
              j++;
              continue;
            }
            break;
          }
          setPos(s.who, s.x, s.y);
          if (j % 2 === 0) hooks.sound(e.who.kind === 'monster' ? 'stepMonster' : 'step');
          await world.stepTo(key, s.x, s.y, stepDur);
          refreshVision();
          j++;
        }
        world.stopMoving(key);
        world.stopMoving('companion');
        i = j - 1;
        break;
      }

      case 'monsterRoll':
        break;

      case 'door': {
        const d = sh.doors.find((dd) => dd.id === e.id);
        if (d) d.open = true;
        const hero = `hero:${e.hero}`;
        if (d) world.face(hero, d.x, d.y);
        world.openDoor(e.id);
        hooks.sound('door');
        if (d) world.fx.burst('door', world.chest([d.x, d.y]));
        await pause(0.45);
        refreshVision();
        break;
      }

      case 'spotted': {
        refreshVision();
        hooks.sound('alert');
        const hero = sh.heroes.find((h) => h.id === sh.active);
        const seen = sh.monsters.filter((m) => e.ids.includes(m.id)).map((m) => [m.x, m.y] as [number, number]);
        world.frameTiles(hero ? [[hero.x, hero.y], ...seen] : seen);
        for (const id of e.ids) world.floatText(world.head(`monster:${id}`), '!', TEXT.alert, true);
        await pause(0.55);
        break;
      }

      case 'ambush': {
        const m = sh.monsters.find((mm) => mm.id === e.id);
        if (m) {
          world.setShown(`monster:${e.id}`, true);
          await world.appear(`monster:${e.id}`);
        }
        hooks.sound('alert');
        world.floatText(world.head(`monster:${e.id}`), t('misc.ambush'), TEXT.alert, true);
        world.shake(0.12);
        await pause(0.5);
        break;
      }

      case 'attack': {
        const from = keyOf(e.from);
        const to = keyOf(e.to);
        const tt = world.tileOf(to);
        const ft = world.tileOf(from);
        if (e.from.kind === 'monster') {
          lastWounded = e.damage > 0 ? to : null;
          if (world.isElite(from)) world.eliteFlare(from);
        }
        if (tt) world.face(from, tt[0], tt[1]);
        if (e.spell === 'chain_lightning') {
          // the first strike is the cast's own bolt; the jump to the next foe plays here
          if (chainFrom) {
            const flight = world.fx.bolt('lightning', chainFrom, world.chest(to));
            await pause(flight);
          }
          chainFrom = world.chest(to);
        }
        if (e.spell && scrollBolt) {
          // the ember scroll's bolt: no cast event played it
          scrollBolt = false;
          hooks.sound('spell_ember');
          const fxDur = world.fx.spell(e.spell as SpellVisual, world.chest(from), world.chest(to));
          world.shake(0.08);
          await pause(Math.min(1.1, fxDur * 0.75));
        }
        if (!e.spell) {
          if (ft && !e.ranged) world.face(to, ft[0], ft[1]);
          const isBow = e.from.kind === 'hero' && e.ranged;
          const dur = world.anim(from, e.ranged ? (isBow ? 'shoot' : 'cast') : 'attack');
          await pause(dur * 0.55);
          if (e.ranged) {
            const kind = shotOf(e.from);
            hooks.sound(kind === 'ash' ? 'ash' : 'bow');
            const flight = world.fx.bolt(kind, world.chest(from), world.chest(to));
            await pause(flight * 0.9);
          } else hooks.sound('swing');
        }
        await showAttackDice(e);
        world.fx.impact(world.chest(to), e.damage > 0);
        if (e.damage > 0) {
          hooks.sound(e.to.kind === 'hero' ? 'hurt' : 'hit');
          world.anim(to, 'hit');
          world.floatText(world.head(to), `-${e.damage}`, TEXT.damage, e.damage > 1);
          if (e.crit) {
            // a critical: a bright star and rings on the target, a heavier shake and a real freeze
            hooks.sound('crit');
            world.fx.burst('crit', world.chest(to));
            world.floatText(nameAt(to, 1), t('fx.crit'), TEXT.crit, true, { stroke: '#8a1a08', scale: 1.25, dur: 1.8 });
            world.shake(0.2 + e.damage * 0.04);
            if (!o.reducedMotion) world.hitStop(0.12);
          } else world.shake(0.05 + e.damage * 0.03);
          // hit-stop
          await pause(o.reducedMotion ? 0.05 : 0.12);
        } else {
          hooks.sound('block');
          world.floatText(world.head(to), e.hits ? t('misc.blocked') : t('misc.miss'), TEXT.blocked);
        }
        await pause(0.35);
        break;
      }

      case 'damage': {
        const to = keyOf(e.to);
        world.fx.impact(world.chest(to), true);
        world.anim(to, 'hit');
        world.floatText(world.head(to), `-${e.amount}`, TEXT.damage);
        hooks.sound(e.to.kind === 'hero' ? 'hurt' : 'hit');
        // the dungeon itself struck (a cart, a vent, cold water, whispers): a jolt like a trap's
        if (e.cause === 'hazard') world.shake(0.12);
        await pause(0.4);
        break;
      }

      case 'heal':
        if (e.cause === 'trinket') {
          // the bloodstone drinks a kill: a small blood-red glint
          world.fx.burst('bloodglint', world.chest(`hero:${e.to}`));
          world.floatText(nameAt(`hero:${e.to}`, 1), `+${e.amount}`, TEXT.bloodstone);
          hooks.sound('drain');
          await pause(0.35);
          break;
        }
        world.fx.burst(e.cause === 'event' ? 'mend' : 'heal', world.chest(`hero:${e.to}`));
        world.floatText(world.head(`hero:${e.to}`), `+${e.amount}`, TEXT.heal);
        hooks.sound('heal');
        await pause(0.5);
        break;

      case 'death': {
        const who = e.who;
        const key = keyOf(who);
        if (who.kind === 'monster' && fallen.has(who.id)) {
          // it fell into a chasm: already gone from sight
          const m = sh.monsters.find((mm) => mm.id === who.id);
          if (m) m.alive = false;
          killStreak(e.by, e.streak);
          world.remove(key);
          refreshVision();
          break;
        }
        // a skeleton that leaves its bones crumples into a pile instead of burning away
        const mid = who.kind === 'monster' ? who.id : null;
        const bn = mid ? events.find((x, k): x is Extract<GameEvent, { t: 'bones' }> => k > i && x.t === 'bones' && x.id === mid) : undefined;
        if (mid && bn) {
          const m = sh.monsters.find((mm) => mm.id === mid);
          if (m) m.alive = false;
          killStreak(e.by, e.streak);
          hooks.sound('bones');
          await world.collapseToBones(key, mid, bn.x, bn.y);
          refreshVision();
          break;
        }
        hooks.sound(who.kind === 'hero' ? 'heroDeath' : 'death');
        const dur = world.anim(key, 'death');
        if (who.kind === 'monster') {
          const m = sh.monsters.find((mm) => mm.id === who.id);
          // a hero's killing blow: a brief slow-motion beat leaning towards the victim (longer for a boss)
          if (e.by && !o.fast && !o.reducedMotion) world.slowMo(world.chest(key), m?.boss ? 1.1 : 0.5);
          killStreak(e.by, e.streak);
          if (m) m.alive = false;
          if (m?.boss) world.shake(0.3);
        } else if (who.kind === 'hero') {
          const h = sh.heroes.find((hh) => hh.id === who.id);
          if (h) h.alive = false;
        }
        world.fx.burst('ash', world.chest(key));
        await world.wait(Math.min(dur, 1.8) * (o.fast ? 0.7 : 1));
        if (who.kind === 'monster') world.remove(key);
        else world.setShown(key, false);
        refreshVision();
        break;
      }

      case 'cast': {
        const caster = `hero:${e.hero}`;
        chainFrom = null;
        const to = spellTo(e);
        const tp = e.target ? world.tileOf(figureOf(e.target)) : e.x != null ? [e.x, e.y!] : null;
        if (tp && e.target !== e.hero) world.face(caster, tp[0], tp[1]);
        const dur = world.anim(caster, 'cast');
        hooks.sound(`spell_${SPELLS[e.spell].school}`);
        await pause(dur * 0.5);
        const fxDur = world.fx.spell(e.spell as SpellVisual, world.chest(caster), to);
        const shake = SPELL_SHAKE[e.spell];
        if (shake) world.shake(shake);
        await pause(Math.min(1.1, fxDur * 0.75));
        break;
      }

      case 'resist':
        world.floatText(world.head(`monster:${e.id}`), t('misc.resisted'), TEXT.resisted);
        await pause(0.4);
        break;

      case 'frozen':
        world.setFrozen(`monster:${e.id}`, true);
        hooks.sound('freeze');
        await pause(0.3);
        break;

      case 'thaw':
        world.setFrozen(`monster:${e.id}`, false);
        world.fx.burst('dust', world.chest(`monster:${e.id}`));
        break;

      case 'pushed': {
        setPos({ kind: 'monster', id: e.id }, e.x, e.y);
        await world.slide(`monster:${e.id}`, e.x, e.y, 0.35 * speed);
        refreshVision();
        break;
      }

      case 'buff': {
        const key = `hero:${e.to}`;
        if (e.buff === 'ward' || e.buff === 'veil') world.setWard(key, true);
        const label = { kindle: `+${e.amount ?? 0}⚔`, ward: `+${e.amount ?? 0}⛨`, veil: t('misc.veiled'), haste: `+${e.amount ?? 0}` }[e.buff];
        world.floatText(world.head(key), label, TEXT.buff);
        await pause(0.3);
        break;
      }

      case 'trap': {
        const h = sh.heroes.find((hh) => hh.id === e.hero)!;
        const tr = next.traps.find((tt) => tt.x === h.x && tt.y === h.y);
        if (tr) world.revealTrap(tr.id, tr.type, tr.x, tr.y);
        hooks.sound(`trap_${e.trap}`);
        world.fx.trap(e.trap, world.chest([h.x, h.y]));
        world.shake(0.15);
        if (e.dice?.length) await hooks.dice(e.dice.map((f) => ({ kind: 'rune' as const, face: f, side: 'foe' as const })));
        if (e.damage > 0) {
          world.anim(`hero:${e.hero}`, 'hit');
          world.floatText(world.head(`hero:${e.hero}`), `-${e.damage}`, TEXT.damage);
        }
        await pause(0.6);
        break;
      }

      case 'found': {
        for (const tr of next.traps) {
          if (!tr.found || tr.spent) continue;
          // a trap newly seen (the owl lens finds them as the hero walks): a puff where it lies
          if (!sh.traps.find((x) => x.id === tr.id)?.found) world.fx.burst('dust', world.chest([tr.x, tr.y]));
          const st = sh.traps.find((x) => x.id === tr.id);
          if (st) st.found = true;
          world.revealTrap(tr.id, tr.type, tr.x, tr.y);
        }
        hooks.sound(e.traps || e.secrets ? 'found' : 'search');
        world.floatText(
          world.head(`hero:${e.hero}`),
          e.traps || e.secrets ? t('misc.foundSomething') : t('misc.nothing'),
          e.traps || e.secrets ? TEXT.gold : TEXT.nothing
        );
        for (const d of next.doors) if (d.secret && d.found) world.fx.burst('dust', world.chest([d.x, d.y]));
        await pause(0.6);
        break;
      }

      case 'disarm': {
        const tr = sh.traps.find((tt) => tt.id === e.trap);
        if (tr) world.fx.burst('dust', world.chest([tr.x, tr.y]));
        world.removeTrap(e.trap);
        hooks.sound('disarm');
        await pause(0.4);
        break;
      }

      case 'chest': {
        world.openChest(e.id);
        hooks.sound('chest');
        const c = sh.chests.find((cc) => cc.id === e.id);
        const at = c ? world.chest([c.x, c.y]) : world.chest(`hero:${e.hero}`);
        await pause(0.35);
        if (e.gold) {
          world.fx.burst('gold', at);
          world.floatText(at.clone().setY(1), `+${e.gold}`, TEXT.gold);
          hooks.sound('gold');
        }
        if (e.relic) world.fx.burst('confetti', at);
        await pause(0.5);
        break;
      }

      case 'card': {
        const hero = `hero:${e.hero}`;
        const at = world.chest(hero);
        const finds = [...(e.gear ? [e.gear] : []), ...(e.items ?? [])];
        if (e.gold) {
          world.fx.burst('gold', at);
          world.floatText(world.head(hero), `+${e.gold}`, TEXT.gold);
          hooks.sound('gold');
        } else if (!e.damage && e.card !== 'wanderer') hooks.sound('found');
        if (finds.length) {
          world.fx.burst('glint', at);
          finds.forEach((id, k) => world.floatText(nameAt(hero, k + (e.gold ? 1 : 0)), t(`item.${id}.name`), TEXT.item));
          await pause(0.3);
        }
        await pause(0.5);
        break;
      }

      case 'empty':
        world.floatText(world.head(`hero:${e.hero}`), t('misc.nothing'), TEXT.nothing);
        hooks.sound('search');
        await pause(0.4);
        break;

      case 'pickup':
      case 'drop':
        hooks.sound(e.t === 'pickup' ? 'found' : 'drop');
        world.fx.burst('gold', world.chest(`hero:${e.hero}`));
        break;

      case 'spawn': {
        const m = next.monsters.find((mm) => mm.id === e.id);
        if (!m) break;
        const sm = structuredClone(m);
        sh.monsters.push(sm);
        world.addMonster(m, false);
        const vis = computeVisible(b, sh);
        const key = `monster:${m.id}`;
        if (e.cause === 'ritual' && monsterVisible(sh, vis, sm)) {
          // the rite's summoned dead climb out of the floor beside the circle
          world.frameTiles([[m.x, m.y]]);
          world.fx.burst('rise', world.chest([m.x, m.y]));
          hooks.sound('rise');
          await world.riseFromGround(key);
          if (e.elite) world.eliteFlare(key);
          await pause(0.2);
        } else if (e.cause === 'room' && ambushRoom && monsterVisible(sh, vis, sm)) {
          // a room's ambush: it drops from above
          ambushRoom = false;
          world.frameTiles([[m.x, m.y]]);
          hooks.sound('alert');
          await world.dropIn(key);
          world.floatText(world.head(key), t('misc.ambush'), TEXT.alert, true);
          await pause(0.45);
        } else if (monsterVisible(sh, vis, sm)) {
          world.fx.burst('spawn', world.chest([m.x, m.y]));
          hooks.sound('spawn');
          await world.appear(key);
          if (e.elite) world.eliteFlare(key);
          await pause(0.25);
        } else hooks.sound('stir');
        break;
      }

      case 'message':
        hooks.sound('alert');
        await hooks.banner(t(e.key), 'danger');
        break;

      case 'free':
      case 'lead':
        if (sh.companion) {
          sh.companion.freed = true;
          sh.companion.leader = e.hero;
        }
        world.fx.burst(e.t === 'free' ? 'seal' : 'dust', world.chest('companion'));
        hooks.sound(e.t === 'free' ? 'free' : 'select');
        world.anim('companion', 'cheer');
        await pause(0.6);
        break;

      case 'seal': {
        world.sealAltar(e.id);
        const p = sh.props.find((pp) => pp.id === e.id);
        if (p) {
          p.sealed = true;
          world.fx.burst('seal', world.chest([p.x, p.y]));
        }
        hooks.sound('seal');
        world.shake(0.1);
        await pause(0.9);
        break;
      }

      case 'escape': {
        const who = e.who;
        const key = keyOf(who);
        hooks.sound('escape');
        await world.descend(key);
        if (who.kind === 'hero') {
          const h = sh.heroes.find((hh) => hh.id === who.id);
          if (h) h.escaped = true;
        } else if (sh.companion) sh.companion.escaped = true;
        refreshVision();
        break;
      }

      case 'cleave':
        world.floatText(world.head(`hero:${e.hero}`), t('misc.cleave'), TEXT.cleave, true);
        hooks.sound('cleave');
        await pause(0.3);
        break;

      case 'bossPhase':
        hooks.sound('boss');
        world.shake(0.4);
        world.fx.burst('spawn', world.chest(`monster:${e.id}`));
        world.anim(`monster:${e.id}`, 'cast');
        await hooks.banner(t('misc.bossPhase'), 'danger');
        break;

      case 'holyWater':
        world.anim(`hero:${e.hero}`, 'cast');
        world.fx.burst('seal', world.chest(`monster:${e.target}`));
        hooks.sound('holy');
        await pause(0.5);
        break;

      case 'loot': {
        // coins burst out of the fallen foe and land as a heap (a drop on a heap grows it)
        const dur = world.dropLoot(e.id, e.x, e.y, e.gold, e.items, world.chest([e.x, e.y]).setY(0.7));
        hooks.sound('coins');
        await pause(Math.min(0.6, dur * 0.85));
        break;
      }

      case 'gather': {
        const hero = `hero:${e.hero}`;
        const quick = Boolean(e.end);
        const dur = world.gatherLoot(e.id, hero, quick);
        // the clink as the coins land in the purse
        await pause(dur * 0.65);
        hooks.sound('coins');
        let row = 0;
        if (e.gold) world.floatText(nameAt(hero, row++), `+${e.gold}`, TEXT.gold, true);
        for (const it of e.items) world.floatText(nameAt(hero, row++), t(`item.${it}.name`), TEXT.item);
        if (e.items.length) world.fx.burst('glint', world.chest(hero));
        // at victory the heaps are handed out quickly, one after another
        await pause(quick ? 0.12 : Math.max(0.2, dur * 0.35));
        break;
      }

      case 'use': {
        const hero = `hero:${e.hero}`;
        if (e.item === 'fire_flask' && e.x != null && e.y != null) {
          // a spinning flask arcs to the tile, shatters, and the 3×3 square bursts into flame
          world.face(hero, e.x, e.y);
          const d = world.anim(hero, 'attack');
          await pause(d * 0.4);
          hooks.sound('swing');
          const flight = world.throwItem('fire_flask', world.chest(hero).setY(0.9), world.chest([e.x, e.y]).setY(0.1));
          await pause(flight);
          hooks.sound('glass');
          hooks.sound('spell_ember');
          world.fx.burst('flask', world.chest([e.x, e.y]));
          world.shake(0.14);
          await pause(0.45);
        } else if (e.item === 'smoke_bomb') {
          // dashed down at the hero's feet; the cloud itself comes with the next event
          const d = world.anim(hero, 'attack');
          await pause(d * 0.35);
          const at = world.chest(hero);
          const flight = world.throwItem('smoke_bomb', at.clone().setY(0.9), at.clone().setY(0.06), 0.15);
          await pause(flight);
          world.fx.burst('smoke', at);
        } else if (e.item === 'ember_scroll') {
          // the parchment flares and burns to ash; the bolt follows with the attack
          const tp = e.target ? world.tileOf(`monster:${e.target}`) : null;
          if (tp) world.face(hero, tp[0], tp[1]);
          world.anim(hero, 'cast');
          await pause(0.12);
          hooks.sound('scroll');
          const d = world.burnScroll(hero);
          await pause(d * 0.8);
          scrollBolt = true;
        }
        break;
      }

      case 'smoke':
        world.addSmoke(e.x, e.y, e.r);
        hooks.sound('smoke');
        await pause(0.6);
        break;

      case 'smokeFade':
        world.fadeSmoke(e.x, e.y);
        break;

      case 'terrain': {
        // the ground changes under the party's eyes
        const code = terrainCode(e.terrain);
        const was = new Set(e.tiles.map((i) => sh.terrain[i]));
        for (const i of e.tiles) sh.terrain[i] = code;
        // a cut bridge leaves the chasm it spanned: the cut itself was the show
        const bridged = e.terrain === 'chasm' && was.size === 1 && was.has(terrainCode('bridge'));
        const seen = bridged ? [] : e.tiles.filter((i) => explored[i]);
        // cracked ground giving way (the collapse): the slabs drop with their own crash
        const cracked = e.terrain === 'chasm' && e.tiles.some((i) => prevCracks.has(i));
        if (seen.length) {
          world.frameTiles(tilesXY(seen));
          if (cracked) hooks.sound('slabFall');
          else if (e.terrain === 'rubble') hooks.sound(masonryFell ? 'settle' : 'rumble');
          else if (e.terrain === 'water') {
            // the water spreads: a swell over the stones
            hooks.sound('splash');
            hooks.sound('lap');
          }
          else if (e.terrain === 'embers') hooks.sound('kindle');
          else if (e.terrain === 'dark') hooks.sound('gloom');
          else if (e.terrain === 'chasm') hooks.sound('rumble');
          if (e.terrain === 'rubble' || e.terrain === 'chasm') world.shake(0.14);
        }
        const settle = world.terrainChange(e.tiles, e.terrain);
        // darkness lifting is quiet; the rest is worth watching
        if (seen.length && !(e.terrain === null && was.has(terrainCode('dark')))) await Promise.race([settle, world.wait(1.1 * speed)]);
        else if (seen.length) await pause(0.5);
        refreshVision();
        break;
      }

      case 'collapse':
        // the lord has fallen and the hall comes down: the UI shows the warning; this is the sound and the dust
        sh.collapse = { from: sh.round };
        hooks.sound('collapse');
        world.collapseBegin();
        await pause(o.reducedMotion ? 0.6 : 1.5);
        break;

      case 'cracks': {
        sh.cracks.forEach((i) => prevCracks.add(i));
        sh.cracks = e.tiles.slice();
        e.tiles.forEach((i) => prevCracks.add(i));
        const seen = e.tiles.filter((i) => explored[i]);
        if (seen.length) world.frameTiles(tilesXY(seen));
        hooks.sound('crack');
        world.addCracks(e.tiles);
        await pause(seen.length ? 0.9 : 0.3);
        break;
      }

      case 'tumble': {
        const key = `hero:${e.hero}`;
        setPos({ kind: 'hero', id: e.hero }, e.x, e.y);
        hooks.sound('tumble');
        await world.tumble(key, e.x, e.y);
        refreshVision();
        break;
      }

      case 'masonry': {
        sh.masonry = e.tiles.slice();
        const seen = e.tiles.filter((i) => explored[i]);
        if (seen.length) world.frameTiles(tilesXY(seen));
        hooks.sound('masonryWarn');
        world.markMasonry(e.tiles);
        await pause(0.9);
        break;
      }

      case 'masonryFall': {
        sh.masonry = [];
        masonryFell = true;
        const seen = e.tiles.filter((i) => explored[i]);
        if (seen.length) world.frameTiles(tilesXY(seen));
        hooks.sound('masonry');
        const done = world.masonryFall(e.tiles);
        // the blow lands before the damage that follows
        await Promise.race([done, world.wait(1.1 * speed)]);
        break;
      }

      case 'fall': {
        fallen.add(e.id);
        hooks.sound('trap_pit');
        await world.fall(`monster:${e.id}`);
        break;
      }

      case 'kindle': {
        const hero = `hero:${e.hero}`;
        const tile = world.brazierTile(e.id);
        if (tile) world.face(hero, tile[0], tile[1]);
        world.anim(hero, 'cast');
        if (!sh.kindled.includes(e.id)) sh.kindled.push(e.id);
        await pause(0.2);
        hooks.sound('kindle');
        const d = world.kindle(e.id);
        await pause(Math.min(0.8, d * 0.7));
        break;
      }

      case 'dread':
        sh.dread = e.value;
        world.setDread(e.value);
        break;

      case 'dreadLevel':
        world.tidePulse(e.rising);
        if (e.rising) {
          hooks.sound('tide');
          const at = world.head(`hero:${sh.active}`).add(new THREE.Vector3(0, 0.35, 0));
          world.floatText(at, t('fx.tideRises'), TEXT.tide, true, { stroke: '#3a0a04', scale: 0.8, dur: 2.2 });
          await pause(o.reducedMotion ? 0.6 : 1.0);
        } else {
          hooks.sound('ebb');
          await pause(0.4);
        }
        break;

      case 'dungeon':
        // the card shows in the interface; give it a beat before its effects play
        if (e.card !== 'quiet') await pause(0.6);
        break;

      case 'cart': {
        hooks.sound('cart');
        world.shake(0.1);
        await world.runCart(e.tiles);
        break;
      }

      case 'vents':
        sh.vents = e.tiles.slice();
        world.frameTiles(tilesXY(e.tiles));
        hooks.sound('rumble');
        world.addVents(e.tiles);
        await pause(0.9);
        break;

      case 'erupt': {
        sh.vents = [];
        hooks.sound('erupt');
        const done = world.eruptVents(e.tiles);
        // the blast lands before the burns that follow; the fire dies down behind them
        await Promise.race([done, world.wait(0.9 * speed)]);
        break;
      }

      case 'room': {
        const hero = `hero:${e.hero}`;
        if (e.kind === 'ambush') ambushRoom = true;
        else if (e.kind === 'omen') {
          hooks.sound('omen');
          world.omenRoom(e.room);
          world.fx.burst('omen', world.chest(hero));
          await pause(1.1);
        } else if (e.kind === 'shrine') {
          // the shrine the engine placed: the one in the new state the shadow does not know yet
          const p = next.props.find((pp) => pp.type === 'shrine' && !sh.props.some((q2) => q2.id === pp.id));
          if (p) {
            sh.props.push({ ...p, sealed: false });
            world.frameTiles([[p.x, p.y]]);
            hooks.sound('rumble');
            await world.raiseShrine({ ...p, sealed: false });
            await pause(0.2);
          }
        }
        break;
      }

      case 'pray': {
        const hero = `hero:${e.hero}`;
        const p = sh.props.find((pp) => pp.id === e.id);
        if (p) {
          p.sealed = true;
          world.face(hero, p.x, p.y);
        }
        world.anim(hero, 'cast');
        hooks.sound('pray');
        const d = world.pray(e.id);
        await pause(Math.min(1.2, d * 0.7));
        if (e.heal > 0) {
          world.fx.burst('mend', world.chest(hero));
          world.floatText(world.head(hero), `+${e.heal}`, TEXT.heal);
          hooks.sound('heal');
          await pause(0.4);
        }
        break;
      }

      // ---------------------------------------------------------------- 0.8: room pieces

      case 'explode': {
        const p = sh.pieces.find((pp) => pp.id === e.id);
        // the hero's blow or shot set it off (a flask or a scroll played its own throw)
        if (i === 0) await heroWorks([e.x, e.y], 0.3);
        if (p) p.gone = true;
        world.frameTiles([[e.x, e.y]]);
        hooks.sound('fuse');
        await world.explodeBarrel(e.id, e.x, e.y);
        hooks.sound('blast');
        await pause(o.reducedMotion ? 0.3 : 0.5);
        break;
      }

      case 'chandelier': {
        const p = sh.pieces.find((pp) => pp.id === e.id);
        if (i === 0) await heroWorks([e.x, e.y], 1.05);
        const tiles = p ? chandelierTiles(sh, p) : [[e.x, e.y] as [number, number]];
        if (p) p.gone = true;
        world.frameTiles(tiles);
        hooks.sound('chain');
        await world.dropChandelier(e.id, tiles);
        hooks.sound('crash');
        await pause(0.35);
        break;
      }

      case 'lever': {
        const p = sh.pieces.find((pp) => pp.id === e.id);
        if (i === 0) await heroWorks(world.pieceTile(e.id));
        if (p) p.on = e.on;
        hooks.sound('lever');
        await world.pullLever(e.id, e.on);
        break;
      }

      case 'gate': {
        const d = sh.doors.find((dd) => dd.id === e.id);
        if (d) d.open = e.open;
        world.frameTiles(world.doorTiles(e.id));
        hooks.sound(e.open ? 'gate' : 'gateDown');
        const done = world.setGate(e.id, e.open);
        await Promise.race([done, world.wait((e.open ? 1.0 : 0.6) * speed)]);
        refreshVision();
        break;
      }

      case 'shove': {
        const p = sh.pieces.find((pp) => pp.id === e.id);
        if (i === 0) await heroWorks(world.pieceTile(e.id));
        if (p) {
          p.x = e.x;
          p.y = e.y;
          if (e.filled) p.gone = true;
        }
        hooks.sound('scrape');
        const done = world.shoveStatue(e.id, e.x, e.y, Boolean(e.filled));
        if (e.filled) await done;
        else await Promise.race([done, world.wait(1.3 * speed)]);
        if (e.filled) hooks.sound('crash');
        break;
      }

      case 'cut': {
        const p = sh.pieces.find((pp) => pp.id === e.id);
        if (i === 0) await heroWorks(world.pieceTile(e.id));
        if (p) p.gone = true;
        hooks.sound('snap');
        const done = world.cutBridge(e.id);
        await Promise.race([done, world.wait(0.9 * speed)]);
        break;
      }

      // ---------------------------------------------------------------- 0.8: monsters that behave

      case 'bones': {
        if (!sh.bones.some((bn) => bn.id === e.id)) sh.bones.push({ id: e.id, x: e.x, y: e.y });
        // the collapse already laid them (see 'death'); bones from an unseen fall just lie there
        if (!world.hasBones(e.id)) world.addBones(e.id, e.x, e.y);
        break;
      }

      case 'rise': {
        const key = `monster:${e.id}`;
        sh.bones = sh.bones.filter((bn) => bn.id !== e.id);
        const m = sh.monsters.find((mm) => mm.id === e.id);
        if (m) {
          m.alive = true;
          m.x = e.x;
          m.y = e.y;
        }
        const nm = next.monsters.find((mm) => mm.id === e.id);
        const seen = explored[e.y * b.w + e.x] === 1;
        if (seen) world.frameTiles([[e.x, e.y]]);
        hooks.sound('rise');
        await world.riseBones(e.id, e.x, e.y);
        if (nm && !world.has(key)) world.addMonster({ ...nm, alive: true, x: e.x, y: e.y }, false);
        const vis = computeVisible(b, sh);
        if (m && monsterVisible(sh, vis, m)) {
          world.setShown(key, true);
          await world.appear(key);
        }
        refreshVision();
        await pause(0.2);
        break;
      }

      case 'crush': {
        sh.bones = sh.bones.filter((bn) => bn.id !== e.id);
        const hero = `hero:${e.hero}`;
        world.anim(hero, 'attack');
        await pause(0.25);
        hooks.sound('crush');
        await world.crushBones(e.id);
        await pause(0.2);
        break;
      }

      case 'lurk': {
        const key = `monster:${e.id}`;
        const m = sh.monsters.find((mm) => mm.id === e.id);
        if (m) {
          m.lurking = false;
          m.aware = true;
        }
        if (!world.has(key)) {
          const nm = next.monsters.find((mm) => mm.id === e.id);
          if (nm) world.addMonster(nm, false);
        }
        const at = world.tileOf(key);
        if (at) world.frameTiles([at]);
        hooks.sound('burst');
        await world.burstOut(key);
        world.floatText(world.head(key), t('misc.ambush'), TEXT.alert, true);
        refreshVision();
        await pause(0.15);
        break;
      }

      case 'ritual': {
        const key = `monster:${e.id}`;
        const m = sh.monsters.find((mm) => mm.id === e.id);
        if (e.stage === 'begin') {
          if (m) m.ritual = sh.round;
          const at = world.tileOf(key);
          if (at) world.frameTiles([at]);
          const d = world.anim(key, 'cast');
          hooks.sound('chant');
          world.ritualBegin(key, e.id);
          await pause(Math.max(0.6, d * 0.8));
        } else if (e.stage === 'done') {
          if (m) m.ritual = undefined;
          world.anim(key, 'cast');
          hooks.sound('chant');
          await world.ritualDone(key, e.id);
          hooks.sound('spawn');
          await pause(0.2);
        } else {
          if (m) m.ritual = undefined;
          hooks.sound('fizzle');
          await world.ritualBroken(key, e.id);
        }
        break;
      }

      case 'drain': {
        // a vampiric elite drinks from the wound it dealt
        const key = `monster:${e.id}`;
        const from = lastWounded ?? key;
        hooks.sound('drain');
        const d = world.drain(from, key);
        await pause(d * 0.9);
        world.floatText(nameAt(key, 1), `+${e.amount}`, TEXT.drain);
        await pause(0.25);
        break;
      }

      // ---------------------------------------------------------------- 0.8: trinkets

      case 'sigil': {
        const hero = `hero:${e.hero}`;
        hooks.sound('ward');
        world.fx.burst('ward', world.chest(hero));
        world.floatText(nameAt(hero, 1), t('fx.sigil'), TEXT.sigil, true, { stroke: '#0a1a40', scale: 1.15, dur: 1.8 });
        world.shake(0.12);
        if (!o.reducedMotion) world.hitStop(0.1);
        await pause(0.9);
        break;
      }

      case 'offer': {
        // the choice shows in the interface: a warm shaft of light on the hero meanwhile
        const hero = `hero:${e.hero}`;
        world.fx.burst('shaft', world.chest(hero));
        hooks.sound('offer');
        await pause(0.6);
        break;
      }

      case 'pick':
        if (e.trinket) {
          const hero = `hero:${e.hero}`;
          world.fx.burst('glint', world.chest(hero));
          world.fx.burst('sparkle', world.head(hero).setY(world.head(hero).y - 0.25));
          hooks.sound('found');
          await pause(0.4);
        }
        break;

      case 'phase':
        if (e.phase === 'enemies') {
          world.setActive(null, false);
          await hooks.banner(t('hud.enemyTurn'), 'danger');
        } else {
          sh.round = e.round;
          for (const h of next.heroes) world.setWard(`hero:${h.id}`, false);
          // rituals under way glow brighter: they complete on the cultist's next turn
          for (const m of sh.monsters) if (m.alive && m.ritual !== undefined) world.ritualProgress(m.id, e.round > m.ritual ? 0.8 : 0.4);
          await hooks.banner(t('hud.round', { n: e.round }), 'info');
        }
        break;

      case 'won':
        hooks.sound('victory');
        for (const h of next.heroes) if (h.alive && !h.escaped) world.anim(`hero:${h.id}`, 'cheer');
        world.fx.burst('confetti', world.chest(`hero:${next.active}`));
        await pause(1.2);
        break;

      case 'lost':
        hooks.sound('defeat');
        await pause(1.2);
        break;

      default:
        e satisfies never;
    }
  }
  world.sync(next, computeVisible(b, next));
}
