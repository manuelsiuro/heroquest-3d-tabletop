import { activeHero, adjacentDoors, boardOfState, canSearchTraps, canSearchTreasure, visibleOf } from '../../engine/queries';
import { canTravel } from '../../engine/travel';
import type { GameEvent, GameState } from '../../engine/types';
import { keyLabel, t, useLang } from '../../i18n';
import { updateSettings } from '../../game/settings';
import { Icon } from '../forge/icons';
import { keyOf } from './keys';

export interface CoachState {
  done: string[];
  hidden: boolean;
}

/** The tip `k` retires: the player has done the thing. */
export const coachDone = (c: CoachState, k: string): CoachState => (c.done.includes(k) ? c : { ...c, done: [...c.done, k] });

/** The tips an event retires. */
export function advanceCoach(c: CoachState, e: GameEvent): CoachState {
  switch (e.t) {
    case 'roll':
      return coachDone(c, 'roll');
    case 'travel':
      return coachDone(c, 'travel');
    case 'door':
      return coachDone(c, 'move');
    case 'attack':
      return e.from.kind === 'hero' ? coachDone(c, 'attack') : c;
    case 'phase':
      return e.phase === 'enemies' ? coachDone(c, 'end') : c;
    case 'card':
    case 'empty':
      return coachDone(c, 'treasure');
    case 'found':
      return coachDone(c, 'traps');
    default:
      return c;
  }
}

/** The tutorial tip that fits the moment, or null. Tips retire once the player has done the thing. */
export function coachTip(s: GameState, c: CoachState): string | null {
  if (s.phase !== 'heroes') return null;
  const h = activeHero(s);
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const foes = s.monsters.some((m) => m.alive && vis[m.y * b.w + m.x]);
  // tips also retire from the state itself, so they stay right after a reload
  const opened = s.doors.some((d) => d.open);
  const fought = s.monsters.some((m) => !m.alive) || s.round > 2;
  const done = (k: string) =>
    c.done.includes(k) ||
    (k === 'roll' && (s.round > 1 || s.heroes.some((hh) => hh.turn.rolled != null))) ||
    (k === 'move' && opened) ||
    (k === 'attack' && fought) ||
    (k === 'end' && s.round > 1) ||
    (k === 'treasure' && s.searchedRooms.length > 0) ||
    // the tide tip has its moment in rounds 3 and 4, or until the meter is opened
    (k === 'tide' && s.round > 4);
  if (s.heroes.some((x) => x.downed !== undefined)) return 'fallen';
  if (foes && !done('attack')) return 'attack';
  if (!done('roll') && h.turn.rolled == null) return 'roll';
  if (!done('move') && adjacentDoors(s, h).length) return 'door';
  if (!done('move') && h.turn.rolled != null) return 'move';
  // after round 2 the tide has begun to rise: one word about the meter, while nothing presses
  if (s.round >= 3 && !foes && !done('tide') && h.turn.rolled == null) return 'tide';
  if (done('attack') && !foes && !done('treasure') && canSearchTreasure(s, h) == null) return 'treasure';
  if ((h.turn.acted || (h.turn.rolled != null && h.turn.moveLeft === 0)) && !done('end')) return 'end';
  // the fight over and the room searched: the company can walk on as one
  if (done('treasure') && !done('travel') && canTravel(s) && h.turn.rolled == null) return 'travel';
  if (done('treasure') && !done('traps') && canSearchTraps(s, h) == null && b.region[h.y * b.w + h.x] === 0) return 'traps';
  if (done('treasure')) return 'stair';
  return null;
}

export function Coach({ tip, onHide }: { tip: string; onHide(): void }) {
  useLang();
  return (
    <aside
      className="coach forge-ui f-panel anim-rise absolute left-2 z-20 flex max-w-[min(23.75rem,calc(100vw-16px))] items-start gap-3 py-3 pr-2 pl-3 sm:left-4"
      style={{ bottom: 'calc(var(--safe-bottom) + var(--toolbar-h, 80px) + 20px + var(--coach-lift, 8px))' }}
      role="note"
    >
      <span className="f-medal !h-9 !w-9 shrink-0 text-[#ffcf8a]" aria-hidden="true">
        <Icon name="candle" size={18} className="drop-shadow-[0_0_6px_rgba(255,150,60,0.9)]" />
      </span>
      <p className="self-center text-[0.95rem] leading-snug text-pretty text-[#eadbbf]" key={tip}>
        {/* the key hint only makes sense with a keyboard */}
        {t(`coach.${tip}`, { key: matchMedia('(pointer: fine)').matches ? ` (${keyLabel(keyOf('roll'))})` : '' })}
      </p>
      <button
        className="f-ghost"
        onClick={() => {
          onHide();
          updateSettings({ coach: false });
        }}
        aria-label={t('coach.skip')}
        title={t('coach.skip')}
      >
        <Icon name="close" size={15} />
      </button>
    </aside>
  );
}
