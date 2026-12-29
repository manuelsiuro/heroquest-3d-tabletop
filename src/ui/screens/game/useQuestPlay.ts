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
import { upFor } from '../../../table/feed';
import type { Settings } from '../../../game/settings';
import { t } from '../../../i18n';
import type { DiceTray } from '../../../render/dice3d';
import { linesFor, newNarration, type LogLine } from '../../chronicle';
import { questText, ref } from '../../text';
import type { Board, BoardMade } from './board';
import { followTableAudio } from './tableAudio';
import { questEnd, type QuestEnd } from './questEnd';
import type { RemoteQuest } from './remote';
import { useFeedback } from './useFeedback';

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
  /** The table this quest is played at with others: its host plays the rules. */
  remote?: RemoteQuest;
  settings: RefObject<Settings>;
  world: RefObject<Board | null>;
  /** Plays a step on the board (none: it is only told). */
  onBoard?: BoardMade['play'];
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

  /** At a table of several: the hero of theirs the player chose. */
  const chosen = useRef<HeroClass | null>(null);
  /** The state with this player's own hero up. */
  const own = useCallback((x: GameState): GameState => {
    const { remote } = latest.current;
    if (!remote) return x;
    chosen.current = upFor(x, remote.mine, chosen.current);
    return x.active === chosen.current ? x : { ...x, active: chosen.current };
  }, []);

  const [s, setS] = useState(() => own(o.start));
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
  const startGold = useRef(o.remote?.startGold ?? resume?.startGold ?? o.campaign.party.reduce((a, h) => a + h.gold, 0));
  const tallyRef = useRef<Tally>(structuredClone(o.remote?.tally) ?? resume?.tally ?? { ...newTally(), ...(resume ? { partial: true } : {}) });
  const feedback = useFeedback({ world, tray, settings, busy, resumed: resume ? o.start : null, pouch: o.campaign.pouch });
  const { hooks, tell, settle, showToast } = feedback;

  const over = useCallback((end: GameState): QuestEnd => {
    const result = questEnd(end, startGold.current, tallyRef.current);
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
    sRef.current = own(next);
    setS(sRef.current);
  }, [own]);
  const save = useCallback(() => {
    latest.current.store?.save({ state: sRef.current, log: logRef.current, savedAt: Date.now(), startGold: startGold.current, tally: tallyRef.current });
  }, []);

  /** Plays a step's events on the board, then makes its state current and saves it. */
  const play = useCallback(
    async (prev: GameState, res: StepResult, ours = true) => {
      const w = world.current;
      busyRef.current = true;
      setPlaying(true);
      if (ours) latest.current.onStep();
      const st = settings.current;
      let round = prev.round;
      tally(tallyRef.current, res.events, res.state);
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
        const { onBoard } = latest.current;
        if (onBoard) await onBoard(prev, res, { ...hooks, event: onEvent }, { fast: st.fast, reducedMotion: st.reducedMotion });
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

  /** An order is on its way to the host. */
  const asking = useRef(false);
  /** What this player's last order brought, and who waits for the board to have shown it. */
  const brought = useRef<GameEvent[] | null>(null);
  const still = useRef<Array<() => void>>([]);
  const pumping = useRef(false);
  const refuse = useCallback(
    (why: string) => {
      showToast(t(why));
      audio.play('error');
      return null;
    },
    [showToast]
  );
  /** Has the host carry out an action; what came of it once the board has shown it. */
  const ask = useCallback(
    async (remote: RemoteQuest, a: Action): Promise<GameEvent[] | null> => {
      if (a.a === 'select') {
        if (!remote.mine.includes(a.hero)) return null;
        const h = sRef.current.heroes.find((x) => x.id === a.hero);
        if (!h || h.turn.done) return refuse('err.cannotSelect');
        chosen.current = a.hero;
        goOnWith(sRef.current);
        audio.play('select');
        return [];
      }
      const hero = a.a === 'pick' ? (sRef.current.offer?.hero ?? sRef.current.active) : 'hero' in a ? a.hero : sRef.current.active;
      asking.current = true;
      brought.current = null;
      const why = await remote.send({ o: 'act', hero, a });
      asking.current = false;
      if (why) return refuse(why);
      if (pumping.current) await new Promise<void>((done) => still.current.push(done));
      return brought.current;
    },
    [goOnWith, refuse]
  );

  /** At a table of several, everybody's steps come from the host and are shown one after the other. */
  const { feed } = o.remote ?? {};
  const show = useRef(play);
  show.current = play;
  useEffect(() => {
    if (!feed) return;
    let on = true;
    const pump = async () => {
      if (pumping.current) return;
      pumping.current = true;
      while (on && latest.current.remote) {
        const next = feed.next();
        if (!next) break;
        const { remote } = latest.current;
        // (the shared screen still shows it: nothing can be done here meanwhile)
        const wait = remote.ready(next.rev);
        if (wait) {
          busyRef.current = true;
          setPlaying(true);
          await wait;
          busyRef.current = false;
          setPlaying(false);
          if (!on) break;
        }
        if (next.events) {
          const ours = next.by === remote.you;
          if (ours) brought.current = next.events;
          await show.current(sRef.current, { state: next.state, events: next.events }, ours);
        } else {
          logRef.current = next.log;
          setLog(next.log);
          tallyRef.current = structuredClone(next.tally);
          goOnWith(next.state);
          world.current?.sync(next.state, visibleOf(next.state));
          if (isOver(next.state)) latest.current.onEnd(over(next.state));
        }
        latest.current.remote?.shown(next.rev);
      }
      pumping.current = false;
      for (const done of still.current.splice(0)) done();
    };
    const off = feed.listen(() => void pump());
    return () => {
      on = false;
      off();
    };
  }, [feed, goOnWith, over, world]);

  /** Carries out an action; its events (null: refused, or a step still plays). */
  const dispatch = useCallback(
    async (a: Action): Promise<GameEvent[] | null> => {
      if (busyRef.current || asking.current) return null;
      latest.current.onOrder();
      const { remote } = latest.current;
      if (remote) return ask(remote, a);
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
    [ask, play, setUndo, showToast]
  );

  /** The company walks to a far place: leg after leg until it is there, something happens or the player stops it. */
  const travel = useCallback(
    async (a: Extract<Action, { a: 'travel' }>) => {
      if (travelRef.current || busyRef.current) return;
      // (the host walks on by itself)
      if (latest.current.remote) return void (await dispatch(a));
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
    if (latest.current.remote?.travelling) void latest.current.remote.send({ o: 'halt' });
    travelRef.current = false;
  }, []);
  useEffect(
    () => () => {
      travelRef.current = false;
    },
    []
  );

  /** The player looks at finds of a hero's: nothing of the game moves, only their mark goes. */
  const look = useCallback(
    (hero: HeroClass, ids: FindId[]) => {
      if (busyRef.current) return;
      const { remote } = latest.current;
      if (remote) {
        if (remote.mine.includes(hero) && ids.length) void remote.send({ o: 'look', hero, ids });
        return;
      }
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
    const { remote } = latest.current;
    if (remote) {
      if (remote.mayUndo && !busyRef.current) void remote.send({ o: 'undo' }).then((why) => (why ? refuse(why) : audio.play('click')));
      return;
    }
    const prev = undoRef.current;
    if (!prev || busyRef.current || !mayUndo(sRef.current)) return;
    setUndo(null);
    goOnWith(prev);
    world.current?.sync(prev, visibleOf(prev));
    save();
    audio.play('click');
  }, [goOnWith, refuse, save, setUndo, world]);

  const table = useMemo(
    () => ({
      state: () => sRef.current,
      /** A step is playing. */
      busy: () => busyRef.current,
      travelling: () => travelRef.current || Boolean(latest.current.remote?.travelling),
      /** A hero in this player's hands: all of them, alone. */
      mine: (id: HeroClass) => latest.current.remote?.mine.includes(id) ?? true,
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
  // (a hero may change hands)
  const hands = o.remote?.mine.join();
  useEffect(() => {
    if (hands !== undefined) goOnWith(sRef.current);
  }, [goOnWith, hands]);
  return { s, busy, travelling: travelling || Boolean(o.remote?.travelling), log, canUndo: Boolean((o.remote ? o.remote.mayUndo : mayUndo(s) && undoState) && !busy && s.phase === 'heroes'), feedback, table };
}
