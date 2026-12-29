// Who the company meets on the roads of a land (./regions/<id>/meetings.ts), foes aside: a stranger, two things to do about it, and
// nearly always the choice to walk on. Each is met once in a campaign, but for those of a land's `series`, who come back
// after some days with something new; what was done is a `road:<what>` fact,
// and some come back because of it. Some wait at a place off the main roads (`at`) for the first
// visit. Texts: `meet.<id>`, `.text`, `.<option>`, `.<option>.ok` and, where it can go wrong, `.bad`.

import type { RoadChoice, RoadEffect } from '../road';
import type { Condition } from './folk';
import type { Wild } from './ids';
import type { PlaceId } from './places';
import { everywhere } from './regions';
import { COAST_MEETINGS } from './regions/coast/ids';
import { DEEP_MEETINGS } from './regions/deep/ids';
import { DUNES_MEETINGS } from './regions/dunes/ids';
import { RIME_MEETINGS } from './regions/rime/ids';
import { VALE_MEETINGS } from './regions/vale/ids';

export type MeetEffect =
  | RoadEffect
  | ['food', number]
  /** The company knows for this many days who waits on the roads. */
  | ['scout', number]
  /** A place is on the map from now on (`know:<place>`). */
  | ['place', PlaceId]
  /** Somebody will remember it: the fact `road:<what>`. */
  | ['mark', string];

export interface MeetOption {
  /** What it costs: watches, meals, gold (worth more as the campaign goes on, as on the camp's road). */
  watches?: number;
  meals?: number;
  gold?: number;
  /** The chance that it goes well, where it may not. */
  odds?: number;
  ok: readonly MeetEffect[];
  bad?: readonly MeetEffect[];
}

export interface Meeting {
  /** The model that stands on the road (render/models/index.ts `loadFigures`), or the goose; none: only what is told. */
  who?: string;
  /** How large it stands beside the company (1: as its model is). */
  size?: number;
  when?: Condition;
  /** The roads it is met on (any). */
  land?: readonly Wild[];
  /** Only by night, or in the mist. */
  only?: 'night' | 'mist';
  /** Waits at this place for the first visit, and is met nowhere else. */
  at?: PlaceId;
  /** A riddle: what each answer brings is not told before. */
  riddle?: true;
  /** They will not let the company simply walk on. */
  held?: true;
  a: MeetOption;
  b: MeetOption;
}

export const MEETING_IDS = [...VALE_MEETINGS, ...COAST_MEETINGS, ...DUNES_MEETINGS, ...RIME_MEETINGS, ...DEEP_MEETINGS] as const;
export type MeetingId = (typeof MEETING_IDS)[number];

export const MEETINGS = everywhere((r) => r.meetings) as Record<MeetingId, Meeting>;


export const meetOption = (id: MeetingId, o: RoadChoice): MeetOption => MEETINGS[id][o];

export const MEET = {
  /** The chance that a road without an ambush brings somebody. */
  chance: 0.32,
  /** Days before one of a series comes back. */
  days: 12,
  /** One that comes back for what was done is this much likelier than another. */
  again: 3,
};
