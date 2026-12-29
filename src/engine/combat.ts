// Blows and wounds: an attack roll, damage to a hero or a monster, a monster's death (bones, its
// drop, a boss's trinket offer, a slay objective), healing, and barrels blowing up.

import { findSum } from '../content/finds/sum';
import { blowDice, blowPierce, findGuard, findSaver, findWound } from './finds/blow';
import { CRIT_BONUS } from '../content/loot';
import { ELITE } from '../content/elites';
import { TALENT } from '../content/growth';
import { BOND } from '../content/bonds';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { PIECE } from '../content/pieces';
import { SPELLS } from '../content/spells';
import { TERRAIN } from '../content/terrain';
import { TRINKET } from '../content/trinkets';
import { cheb } from './board';
import { easing, pairOf } from './bonds';
import { heroActor, monsterActor, type Ctx } from './ctx';
import { countBlocks, countHits, rollRunes } from './dice';
import { dropHeroKeys, dropMonsterKey } from './doors';
import { goDown } from './downed';
import { awardKill, burnDamage, hasTalent, rushHeal } from './growth';
import { rollDrop } from './loot';
import { lineOfSight, passable } from './los';
import { checkLoss, holdingWin, onSlain, pickNextHero } from './outcome';
import { hazardous, heroAt, heroById, monsterAt, monsterById, nearestHero, onBoard, pinned, monsterVisible, steady, terrainOf, terrainRule, visibleOf } from './queries';
import { pin } from './hold';
import { heroDef } from './stats';
import { next, shuffle } from './rng';
import { nearestFree, spawnNear } from './spawn';
import { breakOmen, plotOmen, woundOmen } from './traits/omens';
import { actFloor, did, foeDefence, gloomOn, heroGap, mark, setAil, soak, traitsOf } from './traits/passive';
import { DX, DY, TRINKETS, Actor, GameEvent, HeroClass, HeroDamageCause, HeroState, MonsterDamageCause, MonsterState, MonsterType, PieceState, SpellId } from './types';
import { changeDread, exitTile, setTerrainTiles } from './world';

export interface AttackOpts {
  ranged?: boolean;
  spell?: SpellId;
  /** Ignore this many of the defender's blocks. */
  pierce?: number;
  /** A fiery blow (a kindled hero's): a skeleton it fells does not rise. */
  fire?: boolean;
  /** A sweep's second blow (a find's cleave): it sweeps no further. */
  swept?: boolean;
}

/** A hero tests their Mind against a dread, hex, trap, or boss effect (1+ Sun or Star saves). */
export function mindResist(ctx: Ctx, h: HeroState, cause: Extract<GameEvent, { t: 'mindSave' }>['cause']): boolean {
  const dice = rollRunes(ctx.s, Math.max(0, h.mind));
  const ok = countBlocks(dice, 'hero') > 0;
  if (ok) ctx.ev.push({ t: 'mindSave', hero: h.id, cause, dice });
  return ok;
}

/** Rolls an attack and applies damage. Returns true when the target died. */
export function resolveAttack(ctx: Ctx, from: Actor, to: Actor, dice: number, opts: AttackOpts = {}): boolean {
  const { s } = ctx;
  // a creature's gloom takes the heart out of a hero's blow (never its last die)
  if (from.kind === 'hero' && !opts.spell) dice = Math.max(Math.min(1, dice), dice - gloomOn(s, heroById(s, from.id)));
  const atk = rollRunes(s, dice);
  const hits = countHits(atk);
  let def: ReturnType<typeof rollRunes>;
  let blocks: number;
  if (to.kind === 'hero') {
    const h = heroById(s, to.id);
    def = rollRunes(s, heroDef(h, Boolean(opts.ranged)));
    blocks = countBlocks(def, 'hero');
  } else if (to.kind === 'monster') {
    const m = monsterById(s, to.id)!;
    def = rollRunes(s, foeDefence(s, m, Boolean(opts.ranged)));
    blocks = countBlocks(def, 'foe');
  } else {
    return false;
  }
  const attacker = from.kind === 'hero' ? heroById(s, from.id) : undefined;
  const beast = from.kind === 'monster' ? monsterById(s, from.id) : undefined;
  const pierce = (opts.pierce ?? 0) + (attacker && to.kind === 'monster' ? blowPierce(attacker, monsterById(s, to.id)!) : 0);
  const effective = Math.max(0, blocks - pierce);
  // a hero's critical: 3+ dice and 3+ Blades (either all Blades or paired with a Star) — scales up with stronger weapons
  let crit = from.kind === 'hero' && to.kind === 'monster' && dice >= 3 && hits >= 3 && (hits === atk.length || atk.includes('star'));
  let damage = crit ? Math.max(1, hits - effective) + CRIT_BONUS : Math.max(0, hits - effective);
  if (damage > 0 && beast?.elite === 'burning') damage += ELITE.burningDamage;
  // a crusher's blow lands heavier
  if (damage > 0 && beast && MONSTERS[beast.type].heavy) damage += BEHAVIOUR.heavyDamage;
  // a catalogue creature: the blow it slips, its hide, its bond with a school
  const struck = to.kind === 'monster' ? monsterById(s, to.id)! : undefined;
  let dodged = false;
  if (struck && damage > 0 && traitsOf(struck)) {
    dodged = next(s) * 100 < (traitsOf(struck)!.dodge ?? 0);
    if (dodged) crit = false;
    damage = dodged ? 0 : soak(struck, damage, opts.spell ? SPELLS[opts.spell].school : opts.fire ? 'ember' : undefined, true);
  }
  // a hero's finds: a blow slipped, a wound lessened
  const landed = damage;
  if (to.kind === 'hero') damage = findGuard(ctx, heroById(s, to.id), damage);
  const slipped = landed > 0 && damage === 0;
  // a friend at their side takes the edge off it
  const friend = to.kind === 'hero' && !s.dev?.invulnerable ? easing(ctx, heroById(s, to.id), damage) : undefined;
  if (friend) damage -= BOND.ease;
  // the developer tool's invulnerable heroes take no damage (the dice still roll, so the game plays on the same)
  if (to.kind === 'hero' && s.dev?.invulnerable) damage = 0;
  ctx.ev.push({
    t: 'attack',
    from,
    to,
    ranged: Boolean(opts.ranged),
    spell: opts.spell,
    atk,
    def,
    hits,
    blocks,
    damage,
    ...(crit ? { crit: true } : {}),
  });
  if (dodged) ctx.ev.push({ t: 'trait', id: struck!.id, trait: 'dodge' });
  if (slipped && to.kind === 'hero') ctx.ev.push({ t: 'findSave', hero: to.id, id: null });
  if (friend && to.kind === 'hero') {
    s.bonds!.eased.push(pairOf(friend.id, to.id));
    ctx.ev.push({ t: 'bond', hero: to.id, friend: friend.id, how: 'ease', n: BOND.ease });
  }
  if (to.kind === 'hero') {
    const h = heroById(s, to.id);
    if (damage > 0) damageHero(ctx, h, damage, null);
    // a vampiric elite drinks from the wound
    if (damage > 0 && beast?.elite === 'vampiric' && beast.alive) {
      const amount = Math.min(ELITE.vampiricHeal, beast.maxBody - beast.body);
      if (amount > 0) {
        beast.body += amount;
        ctx.ev.push({ t: 'drain', id: beast.id, amount });
      }
    }
    // the thorn band bites back at a foe whose blow wounds its wearer
    if (damage > 0 && beast?.alive && !opts.ranged && h.trinket === 'thorn_band') damageMonster(ctx, beast, TRINKET.thornDamage, 'hazard', h.id);
    const thorns = findSum(h, 'spikes');
    if (thorns && damage > 0 && beast?.alive && !opts.ranged) {
      ctx.ev.push({ t: 'findPower', hero: h.id, power: 'spikes', foe: beast.id });
      damageMonster(ctx, beast, thorns, 'hazard', h.id);
    }
    return !h.alive;
  }
  const m = monsterById(s, to.id)!;
  // a fire spell (and the ember scroll's bolt, a cinder bolt) burns too
  const fire = Boolean(opts.fire) || (opts.spell !== undefined && Boolean(SPELLS[opts.spell].fire));
  const act = m.phase;
  if (damage > 0) damageMonster(ctx, m, damage, null, from.kind === 'hero' ? from.id : undefined, fire);
  // spines bite the hand that wounds it (a reach weapon's too: it is hand to hand)
  const spines = traitsOf(m)?.thorns;
  if (spines && damage > 0 && m.alive && attacker && !opts.ranged && !opts.spell) damageHero(ctx, attacker, spines, 'hazard');
  if (attacker && damage > 0) {
    heroWound(ctx, attacker, m, opts, act);
    talentWound(ctx, attacker, m, opts, act);
  }
  return !m.alive;
}

/** Hero h's own blow (or, `ranged`, shot) at foe m, with whatever they had readied for it. True when it fells m. */
export function heroBlow(ctx: Ctx, h: HeroState, m: MonsterState, ranged: boolean): boolean {
  const dice = blowDice(ctx.s, h, m, ranged);
  // a kindled blow is fire (a skeleton it fells stays down)
  const fire = h.kindled;
  h.kindled = false;
  // a bull tonic's strength goes into this one blow
  if (h.might) delete h.might;
  return resolveAttack(ctx, heroActor(h.id), monsterActor(m.id), dice, { ranged, fire });
}

/**
 * What a hero's finds add to a wound they dealt: fire, a stun, dice torn off the foe, Body drunk, a second foe swept.
 * `act`: the boss's as the blow fell. The wound that opens the second one does not hold it: its new move stands.
 */
function heroWound(ctx: Ctx, h: HeroState, m: MonsterState, { spell, swept }: AttackOpts, act: number) {
  const { s, b } = ctx;
  const sear = findSum(h, 'sear');
  if (sear > 0 && m.alive) {
    ctx.ev.push({ t: 'findPower', hero: h.id, power: 'sear', foe: m.id });
    damageMonster(ctx, m, sear, 'fire', h.id);
  }
  if (spell && m.alive) damageMonster(ctx, m, burnDamage(h), 'fire', h.id);
  findWound(ctx, h, m, m.phase === act);
  const leech = onBoard(h) ? heal(h, findSum(h, 'leech')) : 0;
  if (leech > 0) ctx.ev.push({ t: 'findPower', hero: h.id, power: 'leech', foe: m.id }, { t: 'heal', to: h.id, amount: leech, cause: 'item' });
  const cleave = findSum(h, 'cleave');
  if (swept || cleave <= 0 || !onBoard(h) || s.phase === 'won' || s.phase === 'lost') return;
  const vis = visibleOf(s);
  const other = s.monsters.find((o) => o !== m && monsterVisible(s, vis, o) && cheb(o.x, o.y, h.x, h.y) <= 1 && lineOfSight(b, s.doors, h.x, h.y, o.x, o.y));
  if (other) resolveAttack(ctx, heroActor(h.id), monsterActor(other.id), cleave, { swept: true });
}

/** What the capstones make of a wound: the ground shakes, the fire spreads, the foe is held where it stands. */
function talentWound(ctx: Ctx, h: HeroState, m: MonsterState, { spell, ranged }: AttackOpts, act: number) {
  const { s, b } = ctx;
  const near = (at: { x: number; y: number }) =>
    s.monsters.filter((o) => o !== m && o.alive && !o.lurking && cheb(o.x, o.y, at.x, at.y) <= 1 && lineOfSight(b, s.doors, at.x, at.y, o.x, o.y));
  if (s.phase === 'won' || s.phase === 'lost') return;
  if (!spell && !ranged && hasTalent(h, 'aftershock')) for (const o of near(h)) damageMonster(ctx, o, TALENT.shockDamage, 'hazard', h.id);
  if (spell && !m.alive && hasTalent(h, 'wildfire')) for (const o of near(m)) damageMonster(ctx, o, TALENT.wildDamage, 'fire', h.id);
  if (ranged && !spell && m.alive && m.phase === act && !pinned(s, m) && !steady(s, m) && hasTalent(h, 'hobble')) pin(ctx, m, 1);
}

export function damageHero(ctx: Ctx, h: HeroState, amount: number, cause: HeroDamageCause | null) {
  if (!onBoard(h) || amount <= 0 || ctx.s.dev?.invulnerable) return;
  h.body = Math.max(0, h.body - amount);
  if (cause) ctx.ev.push({ t: 'damage', to: heroActor(h.id), amount, cause });
  if (h.body > 0) return;
  // the ward sigil turns the killing blow, once per quest
  if (h.trinket === 'ward_sigil' && !h.sigilUsed) {
    h.sigilUsed = true;
    h.body = TRINKET.sigilBody;
    ctx.ev.push({ t: 'sigil', hero: h.id });
    return;
  }
  if (hasTalent(h, 'last_stand') && !h.stood) {
    h.stood = true;
    h.body = TALENT.standBody;
    ctx.ev.push({ t: 'lastStand', hero: h.id });
    return;
  }
  // a find that does the same, once a quest
  const saver = findSaver(h);
  if (saver) {
    (h.finds.saved ??= []).push(saver.id);
    h.body = Math.min(h.maxBody, saver.body);
    ctx.ev.push({ t: 'findSave', hero: h.id, id: saver.id });
    return;
  }
  goDown(ctx, h);
  if (h.relic) {
    ctx.s.dropped.push({ x: h.x, y: h.y, relic: h.relic });
    ctx.ev.push({ t: 'drop', hero: h.id, relic: h.relic });
    h.relic = undefined;
  }
  if (h.keys) dropHeroKeys(ctx, h);
  const comp = ctx.s.companion;
  if (comp && comp.leader === h.id) comp.leader = null;
  checkLoss(ctx);
  if (ctx.s.phase === 'heroes' && ctx.s.active === h.id) pickNextHero(ctx);
}

/**
 * Damages a monster; `by` is the hero whose blow, spell or item it was (for kill streaks).
 * `final`: a death from it is for good (holy water; fire always is): a skeleton leaves no bones.
 */
export function damageMonster(
  ctx: Ctx,
  m: MonsterState,
  amount: number,
  cause: MonsterDamageCause | null,
  by?: HeroClass,
  final = false
) {
  if (!m.alive || amount <= 0) return;
  m.aware = true;
  m.lurking = false;
  // fire that is not a blow (a flask, a blast, embers): a creature's bond with the ember school counts
  if (cause === 'fire') amount = soak(m, amount, 'ember', false);
  if (amount <= 0) return;
  // no blow carries a boss past its second act: what it deals beyond is lost
  const before = m.body;
  m.body = Math.max(actFloor(m), m.body - amount);
  if (cause) ctx.ev.push({ t: 'damage', to: monsterActor(m.id), amount, cause });
  // a creature that gets up once more
  const second = traitsOf(m)?.second;
  if (m.body <= 0 && second && !did(m, 'second')) {
    mark(m, 'second', 1);
    m.body = Math.min(m.maxBody, second);
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'second', n: m.body });
    return;
  }
  if (m.body <= 0) {
    slay(ctx, m, by, true, final || cause === 'fire');
    return;
  }
  // any wound breaks a ritual
  if (m.ritual !== undefined) {
    m.ritual = undefined;
    ctx.ev.push({ t: 'ritual', id: m.id, stage: 'broken' });
  }
  woundOmen(ctx, m, before - m.body);
  whenHurt(ctx, m);
  if (m.boss && m.phase === 1 && m.phase2At !== undefined && m.body <= m.phase2At) {
    // its first move is behind it
    if (m.omen) breakOmen(ctx, m);
    if (m.did) delete m.did.signature;
    m.phase = 2;
    m.atk += BEHAVIOUR.bossPhaseAtk;
    ctx.ev.push({ t: 'bossPhase', id: m.id });
    changeDread(ctx, 1, 'event');
    for (const h of ctx.s.heroes) {
      if (onBoard(h) && cheb(h.x, h.y, m.x, m.y) <= 1 && !mindResist(ctx, h, 'boss')) {
        damageHero(ctx, h, 1, 'hazard');
      }
    }
    toLair(ctx, m);
    for (const type of m.phase2Summon ?? []) spawnNear(ctx, type, m.x, m.y, 'boss');
    // the second act opens with its new move
    plotOmen(ctx, m, true);
  }
}

/** A boss with a lair (MonsterPlacement) is gone from where it stood, and comes up there. */
function toLair(ctx: Ctx, m: MonsterState) {
  const lair = ctx.q.monsters.find((p) => p.boss && p.id === m.id)?.lair;
  const at = lair && nearestFree(ctx, ...lair, true, (i) => !hazardous(ctx.s, i));
  if (!at) return;
  [m.x, m.y] = at;
  ctx.ev.push({ t: 'blink', id: m.id, x: m.x, y: m.y });
  if (m.name) ctx.ev.push({ t: 'message', key: `${m.name}.lair` });
}

/**
 * A monster dies: the death event (with the killer's streak), the killer's trinket, its drop, a
 * boss's trinket offer, a slay objective. A skeleton that has not risen yet, felled by anything
 * but fire or holy water (`final`), leaves its bones instead: it rises next enemy phase.
 */
export function slay(ctx: Ctx, m: MonsterState, by: HeroClass | undefined, drop: boolean, final = true) {
  const { s } = ctx;
  m.alive = false;
  m.ritual = undefined;
  delete m.omen;
  m.frozen = false;
  const killer = by ? heroById(s, by) : undefined;
  if (killer) {
    killer.turn.kills += 1;
    const streak = killer.turn.kills;
    ctx.ev.push({ t: 'death', who: monsterActor(m.id), by: killer.id, ...(streak >= 2 ? { streak } : {}) });
    if (killer.trinket === 'bloodstone' && onBoard(killer)) {
      const amount = heal(killer, TRINKET.bloodstoneHeal);
      if (amount > 0) ctx.ev.push({ t: 'heal', to: killer.id, amount, cause: 'trinket' });
    }
    findKill(ctx, killer);
    if (killer.trinket === 'lantern_shard') changeDread(ctx, TRINKET.shardTide, 'kill');
    // a delve sellsword's Blood Rush
    const rush = onBoard(killer) ? rushHeal(killer) : 0;
    if (rush) {
      const amount = heal(killer, rush);
      if (amount > 0) ctx.ev.push({ t: 'heal', to: killer.id, amount, cause: 'talent' });
    }
  } else {
    ctx.ev.push({ t: 'death', who: monsterActor(m.id) });
  }
  if (m.key) dropMonsterKey(ctx, m);
  // experience, in the Deep Vaults only (nobody else has any)
  awardKill(ctx, m, killer?.id);
  if (!final && MONSTERS[m.type].rises && !m.risen && !m.boss) {
    s.bones.push({ id: m.id, x: m.x, y: m.y });
    ctx.ev.push({ t: 'bones', id: m.id, x: m.x, y: m.y });
    return;
  }
  finalDeath(ctx, m, drop);
  if (m.boss) {
    const to = killer?.alive ? killer : nearestHero(s, m.x, m.y);
    if (to) makeOffer(ctx, to.id, 'boss');
  }
  onSlain(ctx, m, killer?.id);
  deathThroes(ctx, m, killer);
}

/** What the killer's finds give for a foe felled. */
function findKill(ctx: Ctx, h: HeroState) {
  const amount = onBoard(h) ? heal(h, findSum(h, 'feast')) : 0;
  if (amount > 0) ctx.ev.push({ t: 'findPower', hero: h.id, power: 'feast' }, { t: 'heal', to: h.id, amount, cause: 'item' });
  h.gold += findSum(h, 'spoils');
  const hush = findSum(h, 'hush');
  if (hush) changeDread(ctx, -hush, 'kill');
  const surge = findSum(h, 'surge');
  if (surge && ctx.s.phase === 'heroes' && ctx.s.active === h.id) {
    if (h.turn.rolled === null) h.turn.moveBonus += surge;
    else h.turn.moveLeft += surge;
    ctx.ev.push({ t: 'buff', to: h.id, buff: 'haste', amount: surge });
  }
}

/** A wounded creature splits, or slips away from whoever stands next to it (once a round). */
function whenHurt(ctx: Ctx, m: MonsterState) {
  const t = traitsOf(m);
  if (!t) return;
  const { s, b } = ctx;
  if (t.split && m.body >= t.split && (did(m, 'split') ?? 0) < SPLITS_MAX) {
    const half = Math.max(1, Math.floor(m.body / 2));
    const twin = spawnNear(ctx, m.type, m.x, m.y, 'ritual');
    if (twin) {
      mark(m, 'split', (did(m, 'split') ?? 0) + 1);
      m.body = Math.max(1, m.body - half);
      twin.body = half;
      twin.maxBody = half;
      // it splits no further, and is not worth its slayer's lesson twice
      mark(twin, 'split', SPLITS_MAX);
      twin.risen = true;
      ctx.ev.push({ t: 'trait', id: m.id, trait: 'split' });
    }
  }
  if (t.slip && !pinned(s, m) && did(m, 'slip') !== s.round && heroGap(s, m.x, m.y) <= 1) {
    const here = heroGap(s, m.x, m.y);
    const at = nearestFree(ctx, m.x, m.y, false, (i) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      return cheb(x, y, m.x, m.y) <= t.slip! && heroGap(s, x, y) > here && !hazardous(s, i);
    });
    if (at) {
      mark(m, 'slip', s.round);
      [m.x, m.y] = at;
      ctx.ev.push({ t: 'blink', id: m.id, x: m.x, y: m.y });
    }
  }
}
const SPLITS_MAX = 2;

/** What a creature's death does: a blast, a curse on its slayer, what crawls out of it, the ground it leaves. */
function deathThroes(ctx: Ctx, m: MonsterState, killer: HeroState | undefined) {
  const t = traitsOf(m);
  const { s, b } = ctx;
  if (!t || s.phase === 'won' || s.phase === 'lost') return;
  // (never on the way out: leaving must not burn)
  const here = m.y * b.w + m.x;
  if (t.leaves && !s.terrain[here] && here !== exitTile(ctx)) setTerrainTiles(ctx, [here], t.leaves);
  if (t.brood) for (let i = 0; i < t.brood[1]; i++) spawnNear(ctx, t.brood[0] as MonsterType, m.x, m.y, 'ritual');
  if (t.curse && killer) setAil(ctx, killer, ...t.curse);
  if (t.burst) {
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'burst' });
    for (const h of s.heroes) if (onBoard(h) && cheb(h.x, h.y, m.x, m.y) <= t.burst[1] && lineOfSight(b, s.doors, m.x, m.y, h.x, h.y)) damageHero(ctx, h, t.burst[0], 'hazard');
  }
}

/** What a monster leaves when it is gone for good: an elite lowers the tide; its loot. */
export function finalDeath(ctx: Ctx, m: MonsterState, drop: boolean) {
  if (m.elite) changeDread(ctx, ELITE.tide, 'kill');
  if (drop) rollDrop(ctx, m);
}

/** Offers hero `id` a choice of trinkets they do not wear (replacing an offer still pending). */
export function makeOffer(ctx: Ctx, id: HeroClass, source: 'boss' | 'reliquary') {
  const { s } = ctx;
  const h = heroById(s, id);
  const options = shuffle(s, TRINKETS.filter((t) => t !== h.trinket)).slice(0, TRINKET.offer);
  s.offer = { hero: id, options, source };
  ctx.ev.push({ t: 'offer', hero: id, options: options.slice(), source });
}

/** Something falls or bursts on these tiles: whoever stands on each is hurt, the hero first, then the monster (`by`: the hero who caused it). */
export function strikeTiles(ctx: Ctx, tiles: number[], amount: number, by?: HeroClass) {
  const { s, b } = ctx;
  holdingWin(ctx, () => {
    for (const i of tiles) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const h = heroAt(s, x, y);
      if (h) damageHero(ctx, h, amount, 'hazard');
      const m = monsterAt(s, x, y);
      if (m) damageMonster(ctx, m, amount, 'hazard', by);
    }
  });
}

export function heal(h: HeroState, amount: number): number {
  const before = h.body;
  h.body = Math.min(h.maxBody, h.body + amount);
  return h.body - before;
}

// ---------------------------------------------------------------- barrels

/**
 * A barrel blows up: every figure within the blast (not through walls) takes the barrel damage
 * (fire), and other barrels it reaches blow up in turn. `by`: the hero who set it off.
 */
export function explodeBarrel(ctx: Ctx, first: PieceState, by?: HeroClass) {
  const { s, b } = ctx;
  if (first.type !== 'barrel' || first.gone) return;
  const r = PIECE.barrelRadius;
  first.gone = true;
  const queue = [first];
  holdingWin(ctx, () => {
    for (let qi = 0; qi < queue.length; qi++) {
      const p = queue[qi];
      ctx.ev.push({ t: 'explode', id: p.id, x: p.x, y: p.y });
      catchFire(ctx, p.x, p.y, r, by);
      const near = (o: { x: number; y: number }) =>
        cheb(o.x, o.y, p.x, p.y) <= r && lineOfSight(b, s.doors, p.x, p.y, o.x, o.y);
      for (const h of s.heroes.filter((o) => onBoard(o) && near(o))) damageHero(ctx, h, PIECE.barrelDamage, 'fire');
      for (const m of s.monsters.filter((o) => o.alive && near(o))) damageMonster(ctx, m, PIECE.barrelDamage, 'fire', by);
      for (const o of s.pieces) {
        if (o.type !== 'barrel' || o.gone || !near(o)) continue;
        o.gone = true;
        queue.push(o);
      }
    }
  });
}

/**
 * Fire within `r` of (x, y) clears the ground that burns (not through walls): brambles, webs and tall
 * grass are gone; oil flares from tile to tile, burns whoever stands in it, and is embers for a while.
 */
function catchFire(ctx: Ctx, x: number, y: number, r: number, by?: HeroClass) {
  const { s, b } = ctx;
  const gone: number[] = [];
  const oil: number[] = [];
  const reached = (i: number) => {
    if (!terrainRule(s, i).burnsOff || oil.includes(i)) return;
    (terrainOf(s, i) === 'oil' ? oil : gone).push(i);
  };
  for (let ty = Math.max(0, y - r); ty <= Math.min(b.h - 1, y + r); ty++)
    for (let tx = Math.max(0, x - r); tx <= Math.min(b.w - 1, x + r); tx++) if (lineOfSight(b, s.doors, x, y, tx, ty)) reached(ty * b.w + tx);
  for (let k = 0; k < oil.length; k++) {
    const ox = oil[k] % b.w;
    const oy = (oil[k] - ox) / b.w;
    for (let d = 0; d < 4; d++) {
      const i = (oy + DY[d]) * b.w + ox + DX[d];
      if (passable(b, s.doors, ox, oy, d) && terrainOf(s, i) === 'oil') reached(i);
    }
  }
  setTerrainTiles(ctx, gone, null);
  if (!oil.length) return;
  setTerrainTiles(ctx, oil, 'embers');
  (s.coals ??= []).push({ tiles: oil, until: s.round + TERRAIN.oilRounds - 1 });
  strikeTiles(ctx, oil, TERRAIN.oilDamage, by);
}

/** Fire landing on (x, y) sets off every barrel within `r` (not through walls), and the ground that burns. */
export function igniteBarrels(ctx: Ctx, x: number, y: number, r: number, by: HeroClass) {
  const { s, b } = ctx;
  catchFire(ctx, x, y, r, by);
  for (const p of s.pieces) {
    if (p.type !== 'barrel' || p.gone) continue;
    if (cheb(p.x, p.y, x, y) > r || !lineOfSight(b, s.doors, x, y, p.x, p.y)) continue;
    explodeBarrel(ctx, p, by);
  }
}
