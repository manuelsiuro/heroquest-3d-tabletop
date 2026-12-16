import { Lightbulb, X } from 'lucide-react';
import { activeHero, adjacentDoors, boardOfState, canSearchTraps, canSearchTreasure, visibleOf } from '../../engine/queries';
import type { GameState } from '../../engine/types';
import { keyLabel, t, useLang } from '../../i18n';
import { updateSettings } from '../../game/settings';

export interface CoachState {
  done: string[];
  hidden: boolean;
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
    (k === 'treasure' && s.searchedRooms.length > 0);
  if (foes && !done('attack')) return 'attack';
  if (!done('roll') && h.turn.rolled == null) return 'roll';
  if (!done('move') && adjacentDoors(s, h).length) return 'door';
  if (!done('move') && h.turn.rolled != null) return 'move';
  if (done('attack') && !foes && !done('treasure') && canSearchTreasure(s, h) == null) return 'treasure';
  if ((h.turn.acted || (h.turn.rolled != null && h.turn.moveLeft === 0)) && !done('end')) return 'end';
  if (done('treasure') && !done('traps') && canSearchTraps(s, h) == null && b.region[h.y * b.w + h.x] === 0) return 'traps';
  if (done('treasure')) return 'stair';
  return null;
}

export function Coach({ tip, onHide }: { tip: string; onHide(): void }) {
  useLang();
  return (
    <aside
      className="coach panel anim-rise absolute left-2 z-20 flex max-w-[min(360px,calc(100vw-16px))] items-start gap-2 border-ember-hi/40 p-3 pr-1.5 sm:left-4"
      style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + var(--coach-lift, 8px))' }}
      role="note"
    >
      <Lightbulb size={18} className="mt-0.5 shrink-0 text-ember-hi" aria-hidden="true" />
      <p className="text-sm leading-snug" key={tip}>
        {/* the key hint only makes sense with a keyboard */}
        {t(`coach.${tip}`, { key: matchMedia('(pointer: fine)').matches ? ` (${keyLabel('KeyR')})` : '' })}
      </p>
      <button
        className="btn btn-ghost btn-icon h-8 min-h-8 w-8 min-w-8 shrink-0"
        onClick={() => {
          onHide();
          updateSettings({ coach: false });
        }}
        aria-label={t('coach.skip')}
        title={t('coach.skip')}
      >
        <X size={15} />
      </button>
    </aside>
  );
}
