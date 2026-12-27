// What an edit did, in a few words, told from the scenario before and after it: every edit has a name in the
// history, whoever made it.

import { ALL_ROWS, rebuild } from './objects';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import type { QuestDef } from '../../src/engine/types';

const some = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** How two lists differ: what came, what went, what changed in place. */
function listStep(plural: string, name: (o: unknown, i: number) => string, tiles: (o: unknown) => string, a: readonly unknown[], b: readonly unknown[]): string | null {
  if (a === b) return null;
  const [olds, news] = [new Set(a), new Set(b)];
  const gone = a.filter((o) => !news.has(o));
  const come = b.filter((o) => !olds.has(o));
  if (!gone.length && !come.length) return null;
  const say = (verb: string, list: readonly unknown[], from: readonly unknown[]) => `${verb} ${some(list.length, name(list[0], from.indexOf(list[0])), plural.toLowerCase())}`;
  if (b.length > a.length) return say('Added', come.slice(a.length - b.length), b);
  if (b.length < a.length) return say('Removed', gone.slice(0, a.length - b.length), a);
  const moved = b.some((o, i) => o !== a[i] && tiles(o) !== tiles(a[i]));
  return say(moved ? 'Moved' : 'Changed', come, b);
}

/** Two objects that say the same count as one: an operation that copies them all did not change them all. */
function settled(a: QuestDef, b: QuestDef): QuestDef {
  const lists = new Map(ALL_ROWS.map(([kind, row]) => [kind, new Map(row.list(a).map((o) => [JSON.stringify(o), o]))]));
  return rebuild(b, (kind, o) => lists.get(kind)!.get(JSON.stringify(o)) ?? o);
}

function questStep(a: QuestDef, raw: QuestDef): string {
  const b = settled(a, raw);
  const sized = a.map.length !== b.map.length || a.map[0]?.length !== b.map[0]?.length;
  if (sized) return `Map ${b.map[0]?.length ?? 0}×${b.map.length}`;
  let tiles = 0;
  if (a.map !== b.map) b.map.forEach((row, y) => {
    if (row !== a.map[y]) for (let x = 0; x < row.length; x++) if (row[x] !== a.map[y][x]) tiles++;
  });
  const steps = ALL_ROWS.flatMap(([, row]) => listStep(row.plural, (o, i) => row.name(o, i), (o) => JSON.stringify(row.tiles(o)), row.list(a), row.list(b)) ?? []);
  const floors = (q: QuestDef) => q.map.join('').replace(/[# ]/g, '').length;
  if (tiles && steps.length && floors(a) === floors(b) && steps.every((s) => s.startsWith('Moved'))) return 'Moved a part of the map';
  if (tiles) return steps.length ? `Changed ${some(tiles, 'a tile', 'tiles')} and what is on ${tiles === 1 ? 'it' : 'them'}` : `Painted ${some(tiles, 'a tile', 'tiles')}`;
  if (steps.length === 1) return steps[0];
  if (steps.length) {
    const verbs = new Set(steps.map((s) => s.split(' ')[0]));
    return `${verbs.size === 1 ? [...verbs][0] : 'Changed'} several objects`;
  }
  if (JSON.stringify(a.terrain) !== JSON.stringify(b.terrain)) return 'Changed terrain';
  if (JSON.stringify(a.themes) !== JSON.stringify(b.themes) || JSON.stringify(a.roomShapes) !== JSON.stringify(b.roomShapes)) return 'Changed a room';
  return a.id !== b.id ? `Renamed the quest ${b.id}` : 'Changed the quest’s settings';
}

function chapterStep(a: ScenarioChapter, b: ScenarioChapter): string {
  if (a.quest !== b.quest) return questStep(a.quest, b.quest);
  if (a.i18n !== b.i18n) return 'Changed texts';
  return 'Changed the chapter';
}

/** The name of the step from one scenario to the next. */
export function describeStep(a: ScenarioPack, b: ScenarioPack): string {
  if (a.id !== b.id) return `Opened “${b.title.en || b.id}”`;
  const n = b.chapters.length - a.chapters.length;
  if (n > 0) return `Added ${some(n, 'a chapter', 'chapters')}`;
  if (n < 0) return `Deleted ${some(-n, 'a chapter', 'chapters')}`;
  const changed = b.chapters.flatMap((c, i) => (c !== a.chapters[i] ? [i] : []));
  if (changed.length === 1) {
    const [i] = changed;
    const step = chapterStep(a.chapters[i], b.chapters[i]);
    return b.chapters.length > 1 ? `${step} · chapter ${i + 1}` : step;
  }
  if (changed.length) return a.chapters.every((c) => b.chapters.some((d) => d.quest.id === c.quest.id)) ? 'Changed the chapters’ order' : 'Changed several chapters';
  return 'Changed the scenario';
}
