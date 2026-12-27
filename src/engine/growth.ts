// Experience and levels in the Deep Vaults. A delve hero carries a HeroGrowth (xp, level, the gains
// chosen); every other hero has none, and then nothing here does anything: gainXp is a no-op, the
// talents never apply.
//
// Layering: this module sits beside ctx and party (it imports only content and types), so the
// queries, combat, the reducer and state may all call it.

import { CAMPAIGN_TALENTS, CLASS_TALENTS, FOE_MATCH, LEVEL_BODY, MAX_LEVEL, STAT_CAP, TALENT, TALENT_LEVELS, XP, XP_FOR_LEVEL, levelForXp, monsterXp } from '../content/growth';
import { findSpellDice, findSum } from '../content/finds/sum';
import { HEROES } from '../content/heroes';
import { MONSTERS } from '../content/monsters';
import { parseDelveId, type DelveSpec } from '../content/delve/spec';
import type { Ctx } from './ctx';
import { GROWTH_STATS, Gain, HeroClass, HeroGrowth, HeroState, MonsterState, PartyHero, SpellDef, TalentId, XpReason } from './types';

const heroOf = (ctx: Ctx, id: HeroClass) => ctx.s.heroes.find((h) => h.id === id);

/** A delve run: the same size, floor count and seed (the floors of one delve). */
const delveRun = (d: DelveSpec) => `${d.size}-${d.floors}-${d.seed}`;

/** A fresh hero's growth in run `run`. */
const freshGrowth = (run: string): HeroGrowth => ({ run, xp: 0, level: 1, picks: [] });

/** How many of a stat the hero chose. */
export const statPicks = (g: HeroGrowth | undefined, stat: Gain): number => (g ? g.picks.filter((p) => p === stat).length : 0);

type Learner = Pick<PartyHero, 'growth' | 'talents'>;

/** Learnt in the campaign, or on this delve. */
export const hasTalent = (h: Learner, id: TalentId): boolean => Boolean(h.talents?.includes(id) || h.growth?.picks.includes(id));

/** Talents a campaign hero may learn now, `won` quests in (none: no choice waits). */
export const campaignTalents = (h: Pick<PartyHero, 'cls' | 'talents'>, won: number): TalentId[] =>
  CAMPAIGN_TALENTS.filter((n) => won >= n).length > (h.talents?.length ?? 0) ? CLASS_TALENTS[h.cls].filter((tl) => !h.talents?.includes(tl)) : [];

/** Choices waiting: one a level from 2 up, less those made. */
export const pendingPicks = (h: Pick<PartyHero, 'growth'>): number => (h.growth ? Math.max(0, h.growth.level - 1 - h.growth.picks.length) : 0);

/**
 * What the hero's next choice offers: the four stats not yet at their cap, and at a talent level
 * the class's talents not yet learnt. Empty when no choice waits.
 */
export function gainOptions(h: Pick<PartyHero, 'cls' | 'growth' | 'talents'>): Gain[] {
  const g = h.growth;
  if (!g || !pendingPicks(h)) return [];
  const level = g.picks.length + 2;
  const stats = GROWTH_STATS.filter((st) => statPicks(g, st) < STAT_CAP[st]);
  const talents = TALENT_LEVELS.includes(level) ? CLASS_TALENTS[h.cls].filter((tl) => !hasTalent(h, tl)) : [];
  return [...talents, ...stats];
}

/** Experience still needed for the next level (0 at the top), and the span of the current one (for a bar). */
export function xpProgress(g: HeroGrowth): { into: number; span: number; toNext: number } {
  if (g.level >= MAX_LEVEL) return { into: 1, span: 1, toNext: 0 };
  const from = XP_FOR_LEVEL[g.level - 1];
  const to = XP_FOR_LEVEL[g.level];
  return { into: Math.max(0, g.xp - from), span: to - from, toNext: Math.max(0, to - g.xp) };
}

// ---------------------------------------------------------------- a floor begins

/**
 * Called by createGame for every new game: a delve floor gives each hero their run's growth (a
 * fresh one on the first floor or from another run) and applies it; any other quest drops it.
 */
export function startGrowth(heroes: HeroState[], questId: string) {
  const d = parseDelveId(questId);
  for (const h of heroes) {
    if (!d) {
      delete h.growth;
      h.ward = roundWard(h);
      continue;
    }
    const run = delveRun(d);
    const g = d.floor > 0 && h.growth?.run === run ? h.growth : freshGrowth(run);
    h.growth = { ...g, picks: g.picks.slice() };
    // (on top of the difficulty's bonus and the wounds: state.ts createGame)
    h.maxBody += (g.level - 1) * LEVEL_BODY;
    h.body = h.maxBody;
    h.mind = HEROES[h.cls].mind + statPicks(g, 'mind');
    h.ward = roundWard(h);
  }
}

/** The ward a hero starts each round with (Stoneward), else 0. */
export const roundWard = (h: Learner): number => (hasTalent(h, 'stoneward') ? TALENT.stoneWard : 0);

/** The growth a hero takes to the next floor of the run (none after the last floor, or outside a delve). */
export function carriedGrowth(questId: string, h: Pick<PartyHero, 'growth'>): HeroGrowth | undefined {
  const d = parseDelveId(questId);
  if (!d || !h.growth || d.floor >= d.floors - 1) return undefined;
  return { ...h.growth, picks: h.growth.picks.slice() };
}

// ---------------------------------------------------------------- experience

/**
 * Hero `who` (or every living hero, 'party') gains `amount` experience for `reason`: an `xp` event,
 * then a `levelUp` for each level reached (one more Body at once; the choice waits for the `grow`
 * action). Heroes without growth (outside a delve) gain nothing, so it is safe to call anywhere.
 */
export function gainXp(ctx: Ctx, who: HeroClass | 'party', amount: number, reason: XpReason) {
  const heroes = who === 'party' ? ctx.s.heroes.filter((h) => h.alive) : [heroOf(ctx, who)!];
  for (const h of heroes) {
    const g = h.growth;
    if (!g || amount <= 0 || !h.alive) continue;
    // a scholar's finds teach more
    const gain = Math.floor((amount * (100 + findSum(h, 'lore'))) / 100);
    g.xp += gain;
    ctx.ev.push({ t: 'xp', hero: h.id, amount: gain, reason, xp: g.xp });
    const level = levelForXp(g.xp);
    while (g.level < level) {
      g.level++;
      h.maxBody += LEVEL_BODY;
      h.body += LEVEL_BODY;
      ctx.ev.push({ t: 'levelUp', hero: h.id, level: g.level });
    }
  }
}

/**
 * The depths answer the company's strength (FOE_MATCH): every foe not met yet, standing unaware on
 * ground nobody has seen, gains Body as the living heroes' mean level climbs. Bosses too. Nothing
 * happens without growth (outside a delve), and nothing is drawn.
 */
export function matchFoes(ctx: Ctx) {
  const { s, b } = ctx;
  const grown = s.heroes.filter((h) => h.alive && h.growth);
  if (!grown.length) return;
  const mean = grown.reduce((t, h) => t + h.growth!.level, 0) / grown.length;
  const tier = Math.min(FOE_MATCH.maxTier, Math.floor((mean - 1) / FOE_MATCH.levelsPerTier));
  if (tier <= 0) return;
  for (const m of s.monsters) {
    const had = m.matched ?? 0;
    if (!m.alive || m.aware || had >= tier || s.explored[m.y * b.w + m.x]) continue;
    const add = (tier - had) * FOE_MATCH.body;
    m.maxBody += add;
    m.body += add;
    m.matched = tier;
  }
}

/**
 * A foe is down for good or as bones (a risen skeleton is not worth it twice): its slayer gains
 * its worth, every other living hero a share; with no slayer (a falling stone) all share alike.
 */
export function awardKill(ctx: Ctx, m: MonsterState, by: HeroClass | undefined) {
  if (m.risen || !ctx.s.heroes.some((h) => h.growth)) return;
  const worth = monsterXp(m);
  const share = Math.floor(worth * XP.assist);
  for (const h of ctx.s.heroes) {
    if (h.id === by) gainXp(ctx, h.id, worth, 'kill');
    else if (h.alive) gainXp(ctx, h.id, share, 'assist');
  }
}

/**
 * Spends one of the hero's waiting choices on `gain`. Returns an error key, or null. Stats on the
 * table read the picks (engine/queries heroStatParts); Mind and a ward change the hero at once.
 */
export function grow(ctx: Ctx, id: HeroClass, gain: Gain): string | null {
  const h = heroOf(ctx, id);
  if (!h?.growth || !h.alive) return 'err.noGrowth';
  if (!gainOptions(h).includes(gain)) return 'err.badGain';
  h.growth.picks.push(gain);
  if (gain === 'mind') h.mind += 1;
  if (gain === 'stoneward') h.ward = Math.max(h.ward, TALENT.stoneWard);
  ctx.ev.push({ t: 'grow', hero: h.id, gain, level: h.growth.picks.length + 1 });
  return null;
}

// ---------------------------------------------------------------- talents in play

/** Rune Breaker: more attack dice against the undead and constructs. */
export const talentDice = (h: HeroState, m: MonsterState): number =>
  hasTalent(h, 'rune_breaker') && (MONSTERS[m.type].undead || MONSTERS[m.type].construct) ? TALENT.breakerDice : 0;

/** Deep Well & arcane focus: an attack spell's dice. */
export const spellDice = (h: HeroState, spell: SpellDef): number =>
  spell.dice! + (hasTalent(h, 'deep_well') ? TALENT.wellDice : 0) + (h.equipment.focus ?? 0) + findSpellDice(h, spell.school);

/** Echo: whether the next spell is the first on this floor, which costs nothing. */
export const echoReady = (h: HeroState): boolean => hasTalent(h, 'echo') && !h.echoed;

/** Echo at work: true when this cast is the free one (and marks it used). */
export function echoes(h: HeroState): boolean {
  if (!echoReady(h)) return false;
  h.echoed = true;
  return true;
}

/** Blood Rush: the Body a kill gives back to its slayer. */
export const rushHeal = (h: HeroState): number => (hasTalent(h, 'blood_rush') ? TALENT.rushHeal : 0);

/** Fleetfoot: the movement die is rolled twice, the better kept. */
export const fleetfoot = (h: HeroState): boolean => hasTalent(h, 'fleetfoot');
