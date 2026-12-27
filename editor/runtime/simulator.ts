// Async AI balance simulator powered by the game's real bot (bot/bot.ts).

import { noFinds } from '../../src/content/finds/sum';
import { HERO_ORDER, type GameState, type HeroClass, type PartyHero } from '../../src/engine/types';
import { createGame } from '../../src/engine/state';
import { kitFor, playQuest } from '../../bot/bot';
import type { PartyPreset, ScenarioChapter } from '../../src/scenario/pack';
import { mapSize } from '../core/grid';
import { registerEditorQuest } from './questRegistry';
import { addTrace, noTrace, traceGame, type Trace } from './trace';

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

/** The kit of a company that played the campaign up to the preset's order (another one for each seed), with the finds it had gathered or without. */
export function partyForPreset(preset: PartyPreset, questOrder: number, seed: number, finds = true): PartyHero[] {
  const party = kitFor(presetOrder(preset, questOrder), seed);
  return finds ? party : party.map((h) => ({ ...h, finds: noFinds() }));
}

function classifyDifficulty(winRate: number): SimulationReport['difficulty'] {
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
    /** False: the heroes come without the finds of their kits. */
    finds?: boolean;
    runs: number;
    startSeed?: number;
    maxRounds?: number;
    /** Told once at the end, of all the games played. */
    onTrace?(trace: Trace, games: number): void;
    onProgress?(done: number, total: number, partial: SimulationReport): void;
    signal?: AbortSignal;
  }
): Promise<SimulationReport> {
  const total = Math.max(1, Math.min(40, opts.runs));
  const startSeed = Math.max(1, Math.floor(opts.startSeed ?? 1));
  const maxRounds = Math.max(5, Math.min(200, Math.floor(opts.maxRounds ?? 60)));
  const results: SeedRunResult[] = [];
  let aborted = false;
  const trace = noTrace();
  for (let i = 0; i < total; i++) {
    if (opts.signal?.aborted) {
      aborted = true;
      break;
    }
    const seed = startSeed + i;
    const party = partyForPreset(opts.preset, chapter.quest.order, seed, opts.finds);
    // registered for each run only: the 3D view holds the same quest, and may register it anew between two runs
    const reg = registerEditorQuest(chapter);
    let s: GameState;
    try {
      const run = playQuest(reg.questId, party, seed, maxRounds);
      s = run.state;
      addTrace(trace, traceGame(createGame(reg.quest, party, seed), run.events, mapSize(reg.quest).w));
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
  if (results.length) opts.onTrace?.(trace, results.length);
  return summarize(results, aborted);
}
