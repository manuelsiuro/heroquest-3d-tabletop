import { maxMana } from '../../engine/mana';
import { canCast, heroSpells, spellTargets } from '../../engine/spells';
import { activeHero, adjacentDoors, boardOfState, canAct, canSearchTraps, canSearchTreasure, interactTargets, visibleOf } from '../../engine/queries';
import { canTravel, disarmer } from '../../engine/travel';
import type { GameEvent, GameState, HeroState } from '../../engine/types';
import { keyLabel, t } from '../../i18n';
import { useLang } from '../useLang';
import { updateSettings } from '../../game/settings';
import { Icon } from '../forge/icons';
import { mayGuard } from '../screens/game/leftUndone';
import { keyOf } from './keys';
import { MANA } from '../../content/spells';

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
      return coachDone(c.done.includes('treasure') ? coachDone(c, 'look') : c, 'travel');
    case 'door':
      return coachDone(c, 'move');
    case 'cast':
      return coachDone(c, 'spell');
    case 'attack':
      return e.from.kind === 'hero' ? coachDone(c, 'attack') : c;
    case 'phase':
      if (e.phase !== 'enemies') return c;
      // where the stair is was read by now: the board gets its room back
      // (but only a tip that has had its turn: both wait for the treasure)
      if (c.done.includes('treasure') && c.done.includes('traps')) c = coachDone(c, 'stair');
      if (c.done.includes('treasure')) c = coachDone(c, 'look');
      return coachDone(c, 'end');
    case 'card':
    case 'empty':
      return coachDone(c, 'treasure');
    case 'guard':
      return coachDone(c, 'guard');
    case 'disarm':
      return coachDone(c, 'disarm');
    case 'found':
    case 'trap':
      return coachDone(c, 'traps');
    default:
      return c;
  }
}

/** Whether a spell can be cast now, with something to cast it at. */
const spellReady = (s: GameState, h: HeroState): boolean => canAct(s, h) && heroSpells(h).some((sp) => !canCast(s, h, sp.id) && spellTargets(s, h, sp.id).length > 0);

/** A good moment to stand guard: foes in sight, an action left, no step left to take, nothing in reach (a friend to help up least of all) and no spell to cast. */
export function guardMoment(s: GameState): boolean {
  if (s.phase !== 'heroes') return false;
  const h = activeHero(s);
  return h.turn.rolled != null && h.turn.moveLeft === 0 && mayGuard(s, h) && !spellReady(s, h) && !interactTargets(s, h).length;
}

/** The tutorial tip that fits the moment, or null. Tips retire once the player has done the thing. */
export function coachTip(s: GameState, c: CoachState, touch = false): string | null {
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
    (k === 'spell' && (s.round > 6 || s.heroes.some((hh) => hh.mana < maxMana(hh)))) ||
    (k === 'treasure' && s.searchedRooms.length > 0) ||
    // the tide tip has its moment in rounds 3 and 4, or until the meter is opened
    (k === 'tide' && s.round > 4);
  if (s.heroes.some((x) => x.downed !== undefined)) return 'fallen';
  // a caster with a foe in sight: what the blue gems are, until a first spell is cast
  if (foes && !done('spell') && spellReady(s, h)) return 'spell';
  if (!done('guard') && guardMoment(s)) return 'guard';
  if (foes && !done('attack')) return 'attack';
  if (!done('roll') && h.turn.rolled == null) return 'roll';
  if (!done('move') && adjacentDoors(s, h).length) return 'door';
  if (!done('move') && h.turn.rolled != null) return 'move';
  if (done('attack') && !foes && !done('treasure') && canSearchTreasure(s, h) == null) return 'treasure';
  // after round 2 the tide has begun to rise: one word about the meter, while nothing presses
  if (s.round >= 3 && !foes && !done('tide')) return 'tide';
  if ((h.turn.acted || (h.turn.rolled != null && h.turn.moveLeft === 0)) && !done('end')) return 'end';
  // a first trap found: why the company will not cross it, and who can deal with it
  if (!foes && !done('disarm') && s.traps.some((x) => x.found && !x.spent)) return disarmer(s) ? 'disarm' : 'disarmNone';
  // fingers have no arrow keys to find: how to look around, now that there is somewhere to go
  if (touch && done('treasure') && !foes && !done('look')) return 'look';
  // the fight over and the room searched: the company can walk on as one
  if (done('treasure') && !done('travel') && canTravel(s)) return 'travel';
  // (said before the walk down the corridor, not once its trap has sprung)
  if (done('treasure') && !done('traps') && !s.doors.every((d) => d.open) && canSearchTraps(s, h) == null) return 'traps';
  if (done('treasure') && !done('stair')) return 'stair';
  return null;
}

/** `hero`: whom a tip names. */
export function Coach({ tip, hero, onHide }: { tip: string; hero: string; onHide(): void }) {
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
        {t(`coach.${tip}`, { n: MANA.perRound, hero, key: matchMedia('(pointer: fine)').matches ? ` (${keyLabel(keyOf('roll'))})` : '' })}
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
