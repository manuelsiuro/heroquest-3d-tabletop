// A table as it was stored: what is missing, damaged or unknown is left out, and a company that cannot
// be read at all gives no table.

import { REGIONS } from '../content/world/regions';
import type { PlaceId } from '../content/world/places';
import { HERO_ORDER, type HeroClass } from '../engine/types';
import { mendBook } from '../game/book';
import { isRaw, mendCampaign, mendRun } from '../game/saveCheck';
import { marked, mendQuest, type QuestSave } from '../game/saves';
import type { LogLine } from '../ui/chronicle';
import { newTally } from '../engine/tally';
import { parseScenarioObject } from '../scenario/parseScenario';
import { LONGEST } from './orders';
import { newRoom, MOST_PLAYERS } from './room';
import { list, maybe, oneOf, shape, text, whole, WRONG, type Check } from './shape';
import { COLOURS, PHRASES, type ChatLine, type Player, type Quest, type Room } from './types';

const player = shape({ id: text(), name: text(), colour: oneOf(COLOURS) });
const line = shape({ id: whole(), at: whole(), by: text(), text: maybe(text(LONGEST)), phrase: maybe(oneOf(PHRASES)) });

/** Those of a list that are whole. */
const sound = <T>(check: Check<T>, v: unknown): T[] => (Array.isArray(v) ? v.map(check).filter((x) => x !== WRONG) : []) as T[];

/** The table between two quests; everybody is away. */
export function mendRoom(raw: unknown): Room | null {
  if (!isRaw(raw) || raw.v !== 1 || typeof raw.id !== 'string') return null;
  const campaign = raw.campaign === null ? null : mendCampaign(raw.campaign);
  if (raw.campaign && !campaign) return null;
  const pack = raw.pack ? (parseScenarioObject(raw.pack).pack ?? null) : null;
  const run = pack && mendRun(raw.run);
  const tale = run?.pack === pack?.id;
  const players: Player[] = sound(player, raw.players).slice(0, MOST_PLAYERS);
  const known = (id: unknown): string | null => players.find((p) => p.id === id)?.id ?? null;
  const seats = isRaw(raw.seats) ? raw.seats : {};
  const done = isRaw(raw.done) ? raw.done : {};
  const left = isRaw(raw.left) ? raw.left : {};
  return {
    ...newRoom(raw.id, typeof raw.name === 'string' ? raw.name : ''),
    rev: typeof raw.rev === 'number' && raw.rev >= 0 ? Math.floor(raw.rev) : 0,
    players,
    seats: Object.fromEntries(HERO_ORDER.map((h) => [h, known(seats[h])])) as Record<HeroClass, string | null>,
    leader: known(raw.leader) ?? players[0]?.id ?? null,
    left: Object.fromEntries(players.map(({ id }) => [id, typeof left[id] === 'number' ? left[id] : 0])),
    campaign,
    ...(tale ? { pack, run, at: raw.at === 'tale' && !run?.over && run ? 'tale' : 'land' } : {}),
    way: Array.isArray(raw.way) && campaign ? raw.way.filter((p): p is PlaceId => typeof p === 'string' && Object.hasOwn(REGIONS[campaign.region ?? 'vale'].places, p)) : [],
    chat: sound(line, raw.chat) as ChatLine[],
    book: mendBook(raw.book),
    done: mendDone(done, players),
    // (the results are shown once more to those who had not seen them; a delve's stair is found again)
    over: isRaw(raw.over) && !raw.over.tale && isRaw(raw.over.state) && mendQuest(marked(raw.over as unknown as QuestSave)) ? (raw.over as unknown as Room['over']) : null,
  };
}

export const mendDone = (raw: unknown, players: readonly Player[]): Room['done'] =>
  Object.fromEntries(
    players.flatMap(({ id }) => {
      const ids = isRaw(raw) ? list(text(), 100)(raw[id]) : WRONG;
      return ids === WRONG ? [] : [[id, ids]];
    }),
  );

/** The quest under way in the form of any other save, so that it can also be gone on with alone. */
export const questSave = ({ state, log, tally, startGold, day }: Quest, now: number): QuestSave => marked({ state, log, tally, startGold, savedAt: now, ...(day ? { day } : {}) });

/** The quest a save holds; the company stands still, and nothing is left to take back. */
export function questOfSave(raw: unknown): Quest | null {
  const q = mendQuest(raw);
  if (!q || q.state.phase === 'won' || q.state.phase === 'lost') return null;
  return { id: 0, state: q.state, log: q.log as LogLine[], tally: q.tally ?? { ...newTally(), partial: true }, startGold: q.startGold ?? 0, ...(q.day ? { day: q.day } : {}) };
}
