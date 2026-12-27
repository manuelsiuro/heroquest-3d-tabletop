// What a chapter holds and asks of the company, in numbers, and what stands out over a whole campaign.

import { threatOf } from '../../src/content/bestiary/threat';
import { VALUABLE_GOLD } from '../../src/content/chests';
import { questDepth } from '../../src/content/depth';
import { boardOf, EDGE_WALL } from '../../src/engine/board';
import { DX, DY, OBJECTIVE_NEEDS_EXIT, type Biome, type MonsterPlacement, type Objective, type QuestDef } from '../../src/engine/types';
import { castOf } from './cast';
import { BIOME_CATALOG, OBJECTIVE_CATALOG } from './catalog';
import { isFloorChar, mapSize } from './grid';
import type { LocaleText, ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';

export interface RoomThreat {
  /** The room's letter, '.' for the corridors. */
  room: string;
  foes: number;
  threat: number;
}

export interface ChapterStats {
  level: number;
  depth: number;
  biome: Biome;
  goal: Objective['kind'];
  peaceful: boolean;
  w: number;
  h: number;
  /** Tiles that can be walked, and rooms. */
  floor: number;
  rooms: number;
  foes: number;
  kinds: number;
  /** How hard the rooms are to beat, all together and one by one (the hardest first). */
  threat: number;
  byRoom: RoomThreat[];
  /** Gold in chests, what their valuables sell for, and the reward. */
  gold: number;
  /** Finds in chests, a game on average, and a sure prize. */
  finds: number;
  prize: boolean;
  consumables: number;
  chests: number;
  traders: number;
  /** Tiles walked to the goal, and to the exit if it is needed; null when there is no way. */
  distance: number | null;
  /** About how many rounds a company needs. */
  rounds: number;
  /** Words to read in the longer language, and the minutes that takes. */
  words: number;
  minutes: number;
}

/** Games drawn to know what a chapter usually holds. */
const DRAWS = 6;
/** Words read in a minute, a little slowly: they are read for pleasure. */
const WORDS_A_MINUTE = 180;
/**
 * Rounds a company needs, fitted on the bot in the game's ten chapters and the ten bundled scenarios: the way
 * to walk, and the foes to beat (threat grows with the square of a band's strength). About five rounds out, on average.
 */
const PACE = { base: 3, tile: 0.43, strength: 0.17 };

const sum = <T>(list: readonly T[], of: (x: T) => number) => list.reduce((n, x) => n + of(x), 0);

const cache = new WeakMap<QuestDef, Omit<ChapterStats, 'words' | 'minutes'>>();

export function chapterStats(c: ScenarioChapter): ChapterStats {
  let q = cache.get(c.quest);
  if (!q) cache.set(c.quest, (q = questStats(c.quest)));
  const words = Math.max(...textsOf(c).reduce((n, t) => [n[0] + wordsIn(t.en), n[1] + wordsIn(t.fr)], [0, 0]));
  return { ...q, words, minutes: words / WORDS_A_MINUTE };
}

function questStats(q: QuestDef): Omit<ChapterStats, 'words' | 'minutes'> {
  const draws = Array.from({ length: DRAWS }, (_, i) => castOf(q, i + 1)).filter((x) => x !== null);
  // a map too broken to draw from: what its author placed
  const casts = draws.length ? draws : [{ monsters: q.monsters, chests: q.chests }];
  const rooms = new Map<string, RoomThreat>();
  for (const { monsters } of casts)
    for (const [room, band] of bandsOf(q, monsters)) {
      const r = rooms.get(room) ?? { room, foes: 0, threat: 0 };
      r.foes += band.length / casts.length;
      r.threat += threatOf(band) / casts.length;
      rooms.set(room, r);
    }
  const byRoom = [...rooms.values()].sort((a, b) => b.threat - a.threat);
  const threat = sum(byRoom, (r) => r.threat);
  const distance = goalDistance(q);
  const tiles = q.map.join('');
  const { w, h } = mapSize(q);
  return {
    level: q.order,
    depth: questDepth(q),
    biome: q.biome,
    goal: q.objective.kind,
    peaceful: Boolean(q.peaceful),
    w,
    h,
    floor: [...tiles].filter(isFloorChar).length,
    rooms: new Set([...tiles].filter((ch) => /[a-z]/i.test(ch))).size,
    foes: q.monsters.length,
    kinds: new Set(q.monsters.map((m) => m.type)).size,
    threat,
    byRoom,
    gold: q.reward + sum(q.chests, (c) => c.gold + sum(c.valuables ?? [], (v) => VALUABLE_GOLD[v])),
    finds: sum(casts, (c) => sum(c.chests, (x) => x.finds?.length ?? 0)) / casts.length,
    prize: Boolean(q.prize),
    consumables: sum(q.chests, (c) => c.items?.length ?? 0),
    chests: q.chests.length,
    traders: q.traders?.length ?? 0,
    distance,
    rounds: q.objective.kind === 'hold' ? q.objective.rounds : Math.round(PACE.base + PACE.tile * (distance ?? 0) + PACE.strength * Math.sqrt(threat)),
  };
}

function bandsOf(q: QuestDef, monsters: readonly MonsterPlacement[]): Map<string, MonsterPlacement[]> {
  const out = new Map<string, MonsterPlacement[]>();
  for (const m of monsters) {
    const room = q.map[m.y]?.[m.x] ?? '.';
    // those of a corridor are met one by one
    const key = room === ',' ? '.' : room;
    out.set(key, [...(out.get(key) ?? []), m]);
  }
  return out;
}

/** Steps from a tile to every other, doors taken as open; chests, altars and the like are reached but not walked over. */
function stepsFrom(q: QuestDef, [x0, y0]: readonly [number, number]): (x: number, y: number) => number {
  const b = boardOf(q);
  const steps = new Int32Array(b.w * b.h).fill(-1);
  const queue = [y0 * b.w + x0];
  steps[queue[0]] = 0;
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    if (k && b.solid[i]) continue;
    for (let d = 0; d < 4; d++) {
      const n = i + DY[d] * b.w + DX[d];
      if (b.edge[i * 4 + d] === EDGE_WALL || steps[n] >= 0) continue;
      steps[n] = steps[i] + 1;
      queue.push(n);
    }
  }
  return (x, y) => steps[y * b.w + x] ?? -1;
}

/** The tiles to walk from the start to the goal (altars: the nearest first), then to the exit if the goal asks for it. */
export function goalDistance(q: QuestDef): number | null {
  if (!q.start.length || !q.map[0]?.length) return null;
  const o = q.objective;
  const goals: Array<readonly [number, number]> = [];
  const add = (p: { x: number; y: number } | undefined) => p && goals.push([p.x, p.y]);
  if (o.kind === 'slay' || o.kind === 'slayEscape') add(q.monsters.find((m) => m.id === o.target));
  if (o.kind === 'rescue') add(q.companion);
  if (o.kind === 'retrieve') add(q.chests.find((c) => c.relic === o.relic));
  if (o.kind === 'seal') for (const p of q.props ?? []) if (p.type === 'ward_altar') add(p);
  if (!goals.length && o.kind !== 'escape' && o.kind !== 'hold') return null;
  let at: readonly [number, number] = q.start[0];
  let total = 0;
  const walkTo = (places: Array<readonly [number, number]>): boolean => {
    const steps = stepsFrom(q, at);
    const near = places.filter(([x, y]) => steps(x, y) >= 0).sort((a, b) => steps(...a) - steps(...b))[0];
    if (!near) return false;
    total += steps(...near);
    at = near;
    places.splice(places.indexOf(near), 1);
    return true;
  };
  while (goals.length) if (!walkTo(goals)) return null;
  if (OBJECTIVE_NEEDS_EXIT[o.kind] && !(q.exit && walkTo([q.exit]))) return null;
  return total;
}

const wordsIn = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

/** Every text of a chapter, wherever it stands in its table. */
function textsOf(c: ScenarioChapter): LocaleText[] {
  const isText = (v: LocaleText | Record<string, LocaleText>): v is LocaleText => typeof v.en === 'string' && typeof v.fr === 'string';
  return Object.values(c.i18n).flatMap((v: LocaleText | Record<string, LocaleText> | undefined) => (!v ? [] : isText(v) ? [v] : Object.values(v)));
}

export interface PackWarning {
  chapter: number;
  message: string;
}

export interface PackStats {
  chapters: ChapterStats[];
  total: { foes: number; threat: number; gold: number; finds: number; consumables: number; rounds: number; minutes: number };
  /** How many different ones the campaign has. */
  variety: { foes: number; settings: number; goals: number };
  warnings: PackWarning[];
}

const LIMITS = {
  /** A chapter's threat over the hardest one before it. */
  spike: 3,
  /** ... unless it is this little anyway. */
  threat: 150,
  same: 3,
  rounds: 60,
};

export function packStats(p: ScenarioPack): PackStats {
  const chapters = p.chapters.map(chapterStats);
  const total = { foes: 0, threat: 0, gold: 0, finds: 0, consumables: 0, rounds: 0, minutes: 0 };
  for (const c of chapters) for (const k of Object.keys(total) as Array<keyof typeof total>) total[k] += c[k];
  return {
    chapters,
    total,
    variety: {
      foes: new Set(p.chapters.flatMap((c) => c.quest.monsters.map((m) => m.type))).size,
      settings: new Set(chapters.map((c) => c.biome)).size,
      goals: new Set(chapters.map((c) => c.goal)).size,
    },
    warnings: warningsOf(chapters),
  };
}

function warningsOf(chapters: ChapterStats[]): PackWarning[] {
  const out: PackWarning[] = [];
  let hardest = 0;
  chapters.forEach((c, chapter) => {
    const warn = (message: string) => out.push({ chapter, message });
    if (hardest && c.threat > LIMITS.threat && c.threat > hardest * LIMITS.spike)
      warn(`A sudden spike: its foes are ${(c.threat / hardest).toFixed(1)} times as hard to beat as the hardest chapter before it.`);
    hardest = Math.max(hardest, c.threat);
    const before = chapters[chapter - 1];
    if (before && c.level < before.level) warn(`Its level (${c.level}) is lower than that of the chapter before (${before.level}): poorer chests and softer foes.`);
    if (!c.peaceful && !c.consumables && c.finds < 0.5 && !c.prize && !c.chests) warn('No treasure: there is no chest to open and no prize to win.');
    if (c.rounds > LIMITS.rounds) warn(`Very long: about ${c.rounds} rounds.`);
    if (c.distance === null) warn('The way to its goal cannot be walked.');
    // said once, on the chapter that makes it one too many
    const last = chapters.slice(Math.max(0, chapter - LIMITS.same + 1), chapter + 1);
    const run = (of: (x: ChapterStats) => string) => last.length === LIMITS.same && last.every((x) => of(x) === of(c));
    if (run((x) => x.goal)) warn(`The same goal ${LIMITS.same} chapters in a row (${OBJECTIVE_CATALOG[c.goal].label}).`);
    if (run((x) => x.biome)) warn(`The same setting ${LIMITS.same} chapters in a row (${BIOME_CATALOG[c.biome].label}).`);
  });
  return out;
}
