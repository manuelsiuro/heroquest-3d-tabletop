// The quest as it is played: its state, the steps that move it on (each played on the board, written in
// the chronicle, then saved), the undo of a walk, the company's journeys, and its end.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { DIFFICULTY_DEFS, difficultyOf } from '../../../content/difficulty';
import type { FindId } from '../../../content/finds/finds';
import { questById } from '../../../content/quests';
import type { Campaign } from '../../../engine/campaign';
import { cloneState } from '../../../engine/clone';
import { boardOfState, visibleOf } from '../../../engine/queries';
import { lookedAt } from '../../../engine/finds/carry';
import { step } from '../../../engine/reducer';
import { newTally, tally, type Tally } from '../../../engine/tally';
import { travelGoesOn } from '../../../engine/travel';
import type { Action, GameEvent, GameState, HeroClass, StepResult } from '../../../engine/types';
import { audio } from '../../../game/audio';
import type { QuestSave, QuestStore } from '../../../game/saves';
import type { Settings } from '../../../game/settings';
import { t } from '../../../i18n';
import { animate } from '../../../render/animator';
import type { DiceTray } from '../../../render/dice3d';
import type { World } from '../../../render/scene/world';
import { linesFor, lootGoldOf, newNarration, type LogLine } from '../../chronicle';
import { questText, ref } from '../../text';
import { followTableAudio } from './tableAudio';
import { useFeedback } from './useFeedback';

export interface QuestEnd {
  state: GameState;
  won: boolean;
  /** `loot`: gold the fallen foes dropped and the heroes gathered. */
  stats: { rounds: number; gold: number; slain: number; fallen: number; loot: number };
  tally: Tally;
}

/** The chronicle keeps this many lines. */
const LOG_LINES = 200;

const mayUndo = (s: GameState) => DIFFICULTY_DEFS[difficultyOf(s.difficulty)].allowUndo;
const isOver = (s: GameState) => s.phase === 'won' || s.phase === 'lost';

/** What the taps, the bars and the keys play with: the same functions at every render. */
export type QuestTable = ReturnType<typeof useQuestPlay>['table'];

export function useQuestPlay(o: {
  start: GameState;
  campaign: Campaign;
  resume: QuestSave | null;
  store: QuestStore | null;
  settings: RefObject<Settings>;
  world: RefObject<World | null>;
  tray: RefObject<DiceTray | null>;
  /** An action is asked for: the questions and tips on screen are out of date. */
  onOrder(): void;
  /** A step begins to play. */
  onStep(): void;
  onEvent(e: GameEvent): void;
  onOver?(end: QuestEnd): void;
  onEnd(end: QuestEnd): void;
}) {
  const { resume, settings, world, tray } = o;
  /** The caller's functions, as of the last render. */
  const latest = useRef(o);
  latest.current = o;

  const [s, setS] = useState(o.start);
  const sRef = useRef(s);
  const [playing, setPlaying] = useState(false);
  const busyRef = useRef(false);
  /** The company walks together to a far place, round after round, until something happens or the player stops it. */
  const [travelling, setTravelling] = useState(false);
  const travelRef = useRef(false);
  const busy = playing || travelling;
  const [log, setLog] = useState<LogLine[]>(() => {
    const { id } = questById(o.start.questId);
    return (resume?.log as LogLine[] | undefined) ?? [{ id: 0, round: 1, tone: 'info', text: ref('log.start', { quest: questText(id, 'title'), goal: questText(id, 'goal') }) }];
  });
  // the chronicle as saved with each step (the state above is what renders)
  const logRef = useRef(log);
  /** Where the last walk can be taken back to. */
  const [undoState, setUndoState] = useState<GameState | null>(null);
  const undoRef = useRef<GameState | null>(null);
  // the campaign is only updated when a quest ends, so its purse is the quest's starting gold
  const startGold = useRef(resume?.startGold ?? o.campaign.party.reduce((a, h) => a + h.gold, 0));
  const tallyRef = useRef<Tally>(resume?.tally ?? { ...newTally(), ...(resume ? { partial: true } : {}) });
  // gold gathered from the fallen, for the results (a resumed quest counts its saved chronicle)
  const lootGold = useRef(resume ? lootGoldOf(log) : 0);
  const feedback = useFeedback({ world, tray, settings, busy, resumed: resume ? o.start : null, pouch: o.campaign.pouch });
  const { hooks, tell, settle, showToast } = feedback;

  const over = useCallback((end: GameState): QuestEnd => {
    const result: QuestEnd = {
      state: end,
      won: end.phase === 'won',
      stats: {
        rounds: end.round,
        gold: Math.max(0, end.heroes.reduce((a, h) => a + (h.alive ? h.gold : 0), 0) - startGold.current),
        slain: end.monsters.filter((m) => !m.alive).length,
        fallen: end.heroes.filter((h) => !h.alive).length,
        loot: lootGold.current,
      },
      tally: tallyRef.current,
    };
    latest.current.onOver?.(result);
    return result;
  }, []);
  // the pause before the results; the player may leave the quest during it
  const endTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(endTimer.current), []);

  const setUndo = useCallback((to: GameState | null) => {
    undoRef.current = to;
    setUndoState(to);
  }, []);
  /** This state is the current one from now on. */
  const goOnWith = useCallback((next: GameState) => {
    sRef.current = next;
    setS(next);
  }, []);
  const save = useCallback(() => {
    latest.current.store?.save({ state: sRef.current, log: logRef.current, savedAt: Date.now(), startGold: startGold.current, tally: tallyRef.current });
  }, []);

  /** Plays a step's events on the board, then makes its state current and saves it. */
  const play = useCallback(
    async (prev: GameState, res: StepResult) => {
      const w = world.current;
      busyRef.current = true;
      setPlaying(true);
      latest.current.onStep();
      const st = settings.current;
      let round = prev.round;
      tally(tallyRef.current, res.events, res.state);
      for (const e of res.events) if (e.t === 'gather') lootGold.current += e.gold;
      const ended = isOver(res.state) ? over(res.state) : null;
      // the chronicle's memory of this step (an event card and the lines it leads to)
      const nar = newNarration();
      const told: string[] = [];
      const onEvent = (e: GameEvent) => {
        if (e.t === 'phase' && e.phase === 'heroes') round = e.round;
        tell(e, res.state, told);
        const lines = linesFor([e], res.state, round, nar);
        if (lines.length) {
          logRef.current = [...logRef.current.slice(1 - LOG_LINES), ...lines];
          setLog(logRef.current);
        }
        latest.current.onEvent(e);
      };
      try {
        if (w) await animate(w, prev, res.state, res.events, { ...hooks, event: onEvent }, { fast: st.fast, reducedMotion: st.reducedMotion });
        else res.events.forEach(onEvent);
      } catch (err) {
        console.error(err);
        w?.sync(res.state, visibleOf(res.state));
      }
      // the player left the quest mid-animation: the last save stands, nothing else to do
      if (w && !w.alive) return;
      goOnWith(res.state);
      settle();
      busyRef.current = false;
      setPlaying(false);
      followTableAudio(res.state);
      if (ended) endTimer.current = window.setTimeout(() => latest.current.onEnd(ended), 900);
      else save();
    },
    [goOnWith, hooks, over, save, settings, settle, tell, world]
  );

  /** Carries out an action; its events (null: refused, or a step still plays). */
  const dispatch = useCallback(
    async (a: Action): Promise<GameEvent[] | null> => {
      if (busyRef.current) return null;
      latest.current.onOrder();
      const prev = sRef.current;
      const res = step(prev, a);
      if (res.error) {
        showToast(t(res.error));
        audio.play('error');
        return null;
      }
      // only a pure walk can be taken back, with no discovery or event (and never in Grimdark)
      setUndo(mayUndo(prev) && a.a === 'move' && res.events.length > 0 && res.events.every((e) => e.t === 'step') ? prev : null);
      await play(prev, res);
      return res.events;
    },
    [play, setUndo, showToast]
  );

  /** The company walks to a far place: leg after leg until it is there, something happens or the player stops it. */
  const travel = useCallback(
    async (a: Extract<Action, { a: 'travel' }>) => {
      if (travelRef.current || busyRef.current) return;
      travelRef.current = true;
      setTravelling(true);
      const goal = a.y * boardOfState(sRef.current).w + a.x;
      for (let more = true; more && travelRef.current; ) {
        const events = await dispatch(a);
        more = events !== null && !busyRef.current && travelGoesOn(events, sRef.current, a.hero, goal);
      }
      travelRef.current = false;
      setTravelling(false);
    },
    [dispatch]
  );
  const stopTravel = useCallback(() => {
    travelRef.current = false;
  }, []);
  useEffect(() => stopTravel, [stopTravel]);

  /** The player looks at finds of a hero's: nothing of the game moves, only their mark goes. */
  const look = useCallback(
    (hero: HeroClass, ids: FindId[]) => {
      if (busyRef.current) return;
      const seen = (s: GameState) => {
        const next = cloneState(s);
        lookedAt(next.heroes.find((h) => h.id === hero)!, ids);
        return next;
      };
      goOnWith(seen(sRef.current));
      // (a walk taken back does not make them new again)
      if (undoRef.current) setUndo(seen(undoRef.current));
      if (!isOver(sRef.current)) save();
    },
    [goOnWith, save, setUndo]
  );

  const undoMove = useCallback(() => {
    const prev = undoRef.current;
    if (!prev || busyRef.current || !mayUndo(sRef.current)) return;
    setUndo(null);
    goOnWith(prev);
    world.current?.sync(prev, visibleOf(prev));
    save();
    audio.play('click');
  }, [goOnWith, save, setUndo, world]);

  const table = useMemo(
    () => ({
      state: () => sRef.current,
      /** A step is playing. */
      busy: () => busyRef.current,
      travelling: () => travelRef.current,
      dispatch,
      travel,
      stopTravel,
      undoMove,
      look,
      play,
      over,
      showToast,
    }),
    [dispatch, look, over, play, showToast, stopTravel, travel, undoMove]
  );
  return { s, busy, travelling, log, canUndo: Boolean(mayUndo(s) && undoState && !busy && s.phase === 'heroes'), feedback, table };
}
