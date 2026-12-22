// Async AI balance simulator powered by the game's real bot (tests/bot.ts).

import { findTable } from '../../src/content/finds/placing';
import { pick } from '../../src/content/delve/grid';
import { questDepth } from '../../src/content/depth';
import { FINDS, type FindId } from '../../src/content/finds/finds';
import { receiveFind, wearable } from '../../src/engine/finds/carry';
import { freshParty } from '../../src/engine/state';
import { HERO_ORDER, type GameState, type HeroClass, type PartyHero } from '../../src/engine/types';
import { hashStr, rng } from '../../src/lib/math';
import { kitFor, playQuest } from '../../tests/bot';
import type { PartyPreset, ScenarioChapter } from '../core/types';
import { registerEditorQuest } from './questRegistry';

export interface SeedRunResult {
  seed: number;
  won: boolean;
  reason: 'won' | 'tpk' | 'timeout';
  rounds: number;
  deaths: number;
  fallenHeroes: HeroClass[];
  slain: number;
  totalMonsters: number;
  gold: number;
}

export interface SimulationReport {
  seeds: SeedRunResult[];
  winRate: number;
  avgRounds: number;
  avgWinRounds: number;
  avgAllRounds: number;
  avgDeaths: number;
  avgSlain: number;
  avgGold: number;
  tpkCount: number;
  timeoutCount: number;
  heroDeathCounts: Record<HeroClass, number>;
  difficulty: 'Trivial' | 'Fair' | 'Challenging' | 'Brutal' | 'Impossible';
  aborted?: boolean;
}

/** The campaign order each preset stands for. */
const presetOrder = (preset: PartyPreset, questOrder: number): number => ({ fresh: 0, mid: 4, veteran: 9, chapter: questOrder })[preset];

/** A find won in about every second quest, for each hero. */
const findsOwned = (order: number): number => 1 + Math.floor(order / 2);

/** The preset's party with finds of its depth, drawn from the seed and worn where a slot is free. */
function withFinds(party: PartyHero[], order: number, seed: number): PartyHero[] {
  const r = rng(hashStr(`kit:${seed}`));
  const table = findTable(questDepth({ id: '', order }));
  const met = new Set<FindId>();
  return party.map((p) => {
    const hero = structuredClone(p);
    for (let i = 0; i < findsOwned(order); i++) {
      const id = pick(r, table.filter(([f]) => !met.has(f) && (FINDS[f].kind === 'use' || wearable(hero.cls, f))));
      met.add(id);
      receiveFind(hero, id);
    }
    return hero;
  });
}

export function partyForPreset(preset: PartyPreset, questOrder: number, finds?: { seed: number }): PartyHero[] {
  const party = basePartyFor(preset, questOrder);
  return finds ? withFinds(party, presetOrder(preset, questOrder), finds.seed) : party;
}

function basePartyFor(preset: PartyPreset, questOrder: number): PartyHero[] {
  switch (preset) {
    case 'fresh':
      return freshParty();
    case 'mid':
      return kitFor(4);
    case 'veteran':
      return kitFor(9);
    case 'chapter':
    default:
      return kitFor(questOrder);
  }
}

export function classifyDifficulty(winRate: number): SimulationReport['difficulty'] {
  if (winRate >= 0.95) return 'Trivial';
  if (winRate >= 0.72) return 'Fair';
  if (winRate >= 0.45) return 'Challenging';
  if (winRate > 0.05) return 'Brutal';
  return 'Impossible';
}

function summarize(seeds: SeedRunResult[], aborted = false): SimulationReport {
  const n = Math.max(1, seeds.length);
  const wins = seeds.filter((s) => s.won);
  const winRate = seeds.length ? wins.length / n : 0;
  const avgAllRounds = seeds.length ? seeds.reduce((a, b) => a + b.rounds, 0) / n : 0;
  const avgWinRounds = wins.length ? wins.reduce((a, b) => a + b.rounds, 0) / wins.length : 0;
  const avgRounds = wins.length ? avgWinRounds : avgAllRounds;
  const avgDeaths = seeds.length ? seeds.reduce((a, b) => a + b.deaths, 0) / n : 0;
  const avgSlain = seeds.length ? seeds.reduce((a, b) => a + b.slain, 0) / n : 0;
  const avgGold = seeds.length ? seeds.reduce((a, b) => a + b.gold, 0) / n : 0;
  const tpkCount = seeds.filter((s) => s.reason === 'tpk').length;
  const timeoutCount = seeds.filter((s) => s.reason === 'timeout').length;
  const heroDeathCounts: Record<HeroClass, number> = {
    sellsword: 0,
    runesmith: 0,
    ranger: 0,
    arcanist: 0,
  };
  for (const r of seeds) {
    for (const hc of r.fallenHeroes) {
      if (hc in heroDeathCounts) heroDeathCounts[hc]++;
    }
  }
  return {
    seeds,
    winRate,
    avgRounds,
    avgWinRounds,
    avgAllRounds,
    avgDeaths,
    avgSlain,
    avgGold,
    tpkCount,
    timeoutCount,
    heroDeathCounts,
    difficulty: classifyDifficulty(winRate),
    ...(aborted ? { aborted: true } : {}),
  };
}

export async function runBalanceSimulation(
  chapter: ScenarioChapter,
  opts: {
    preset: PartyPreset;
    /** The heroes also own finds, drawn anew for each run. */
    finds?: boolean;
    runs: number;
    startSeed?: number;
    maxRounds?: number;
    onProgress?(done: number, total: number, partial: SimulationReport): void;
    signal?: AbortSignal;
  }
): Promise<SimulationReport> {
  const total = Math.max(1, Math.min(40, opts.runs));
  const startSeed = Math.max(1, Math.floor(opts.startSeed ?? 1));
  const maxRounds = Math.max(5, Math.min(200, Math.floor(opts.maxRounds ?? 60)));
  const results: SeedRunResult[] = [];
  let aborted = false;
  for (let i = 0; i < total; i++) {
    if (opts.signal?.aborted) {
      aborted = true;
      break;
    }
    const seed = startSeed + i;
    const party = partyForPreset(opts.preset, chapter.quest.order, opts.finds ? { seed } : undefined);
    // registered for each run only: the 3D view holds the same quest, and may register it anew between two runs
    const reg = registerEditorQuest(chapter);
    let s: GameState;
    try {
      s = playQuest(reg.questId, party, seed, maxRounds).state;
    } finally {
      reg.dispose();
    }
    const fallenHeroes = s.heroes
      .filter((h) => !h.alive && HERO_ORDER.includes(h.cls))
      .map((h) => h.cls);
    const reason: SeedRunResult['reason'] = s.phase === 'won' ? 'won' : s.phase === 'lost' ? 'tpk' : 'timeout';
    results.push({
      seed,
      won: reason === 'won',
      reason,
      rounds: s.round,
      deaths: s.heroes.filter((h) => !h.alive).length,
      fallenHeroes,
      slain: s.monsters.filter((m) => !m.alive).length,
      totalMonsters: s.monsters.length,
      gold: s.heroes.reduce((a, h) => a + h.gold, 0),
    });
    const partial = summarize(results);
    opts.onProgress?.(i + 1, total, partial);
    // Yield to browser event loop between runs so progress updates smoothly
    await new Promise((r) => setTimeout(r, 0));
  }
  return summarize(results, aborted);
}
