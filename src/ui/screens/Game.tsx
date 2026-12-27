import type { FindId } from '../../content/finds/finds';
import { canUseFind, findTargets, useRule } from '../../engine/finds/targets';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DIFFICULTY_DEFS, difficultyOf } from '../../content/difficulty';
import type { EventCardId } from '../../content/events';
import { HEROES } from '../../content/heroes';
import { questById } from '../../content/quests';
import { SKILLS } from '../../content/skills';
import { type Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import { weatherOver } from '../../content/world/weather';
import {
  activeHero,
  attackTargets,
  beltCount,
  beltTargets,
  canAct,
  canUse,
  dreadLevel,
  heroById,
  holyWaterTargets,
  pieceById,
  pieceTargets,
  reachable,
  visibleOf,
  boardOfState,
  questOf,
} from '../../engine/queries';
import { heroSpells, spellTargets } from '../../engine/spells';
import { foePlans, type FoePlan } from '../../engine/ai';
import { step } from '../../engine/reducer';
import { skillTargets } from '../../engine/skills';
import { travelGoesOn } from '../../engine/travel';
import { Action, BELT_ITEMS, BeltItem, GameEvent, GameState, HeroClass, PieceState, SpellId, StepResult } from '../../engine/types';
import { devStep } from '../../engine/devOps';
import { devBridge } from '../../dev/bridge';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { type QuestSave, type QuestStore } from '../../game/storage';
import { newTally, tally, type Tally } from '../../engine/tally';
import { messageKey, phaseKey, t, useLang } from '../../i18n';
import { animate, type DiceHighlight, type DiceRequest } from '../../render/animator';
import { CameraView, PickResult } from '../../render/scene/world';
import { lootGoldOf, linesFor, LogLine, newNarration } from '../chronicle';
import { BELT_UI, beltError } from '../contentText';
import { captiveName, ref, questT, questText, tr } from '../text';
import { ActionBar, interactKind, type ActId, type Menu } from '../hud/ActionBar';
import { HeroCards } from '../hud/HeroCards';
import { Chronicle } from '../hud/Chronicle';
import { TopBar } from '../hud/TopBar';
import { voice } from '../../game/voice';
import { barkMs, bossesInSight, createBarker, type Bark } from '../barks';
import { Bubble } from '../hud/Bubble';
import { advanceCoach, Coach, coachDone, coachTip, CoachState } from '../hud/Coach';
import { Banner, BannerState } from '../hud/Banner';
import { QuestIntro } from '../hud/QuestIntro';
import { GameMenu } from '../hud/GameMenu';
import { useShort } from '../stage/menuStage';
import { GroundTip, groundTipAt } from '../hud/GroundTip';
import { Inventory, type InventoryUse } from '../hud/Inventory';
import { EventCard, type EventCardState } from '../hud/EventCard';
import { TrinketOffer } from '../hud/TrinketOffer';
import { LevelUpChoice } from '../hud/Growth';
import { folkNear } from '../../engine/talk';
import { tradersNear } from '../../engine/trade';
import type { FolkId } from '../../content/world/folk';
import { Icon } from '../forge/icons';
import { AskBar, ConfirmBar } from '../hud/ConfirmBar';
import { TradePanel } from '../hud/TradePanel';
import { TalkPanel } from '../hud/TalkPanel';
import { pendingPicks } from '../../engine/growth';
import { useTransient } from '../components/hooks';
import { modeTargets, type Mode } from './game/modes';
import { bashChoices, doorChoices, useChoices, type DisambigOption } from './game/disambiguate';
import { leftUndone } from './game/leftUndone';
import { nextSpot } from './game/goal';
import { pickOutcome, whyNothing, type Met } from './game/pick';
import { GoalPointer, useFollowHero } from '../hud/GoalPointer';
import { useBoardHighlights } from './game/useBoardHighlights';
import { useGameKeys } from './game/useGameKeys';
import { LevelMap } from '../hud/LevelMap';
import { useWorld } from './game/useWorld';

export interface QuestEnd {
  state: GameState;
  won: boolean;
  /** `loot`: gold the fallen foes dropped and the heroes gathered. */
  stats: { rounds: number; gold: number; slain: number; fallen: number; loot: number };
  tally: Tally;
}

const NO_PLANS: readonly FoePlan[] = [];
const VIEWS: CameraView[] = ['table', 'iso', 'top', 'hero'];

/** 2 if a visible alive boss is in Phase 2, 1 if engaged, else 0. */
function bossAudioLevel(s: GameState, vis: ArrayLike<number>, w: number): 0 | 1 | 2 {
  let lvl: 0 | 1 | 2 = 0;
  for (const m of s.monsters) {
    if (!m.alive || !m.boss) continue;
    if (m.phase === 2) return 2;
    if (m.aware && vis[m.y * w + m.x]) lvl = 1;
  }
  return lvl;
}

/** A tap's word for the player; those about the exit name what must be brought out. */
const exitWord = (s: GameState, key: string) => {
  const o = questOf(s).objective;
  return t(key, { relic: o.kind === 'retrieve' ? t(`relic.${o.relic}`) : '', name: o.kind === 'rescue' ? tr(captiveName(s)) : '' });
};

/** The chronicle keeps this many lines. */
const LOG_LINES = 200;

export function Game(props: {
  /** The game as it begins (App makes it, so that its figures are loaded first), or as it was saved. */
  start: GameState;
  campaign: Campaign;
  resume: QuestSave | null;
  /** Where the game is kept as it goes (null, a scenario of the library: nowhere). */
  store: QuestStore | null;
  onExit(): void;
  /** The quest is won or lost: called at once, before its last action plays on the table (which the player may leave). */
  onOver?(end: QuestEnd): void;
  /** The table is still again: time for the results. */
  onEnd(end: QuestEnd): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const { store } = props;
  const quest = questById(props.start.questId);
  const [s, setS] = useState(props.start);
  const sRef = useRef(s);
  // the campaign is only updated when a quest ends, so its purse is the quest's starting gold
  const startGold = useRef(props.resume?.startGold ?? props.campaign.party.reduce((a, h) => a + h.gold, 0));
  const [playing, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [mode, setMode] = useState<Mode>(null);
  /** The action bar's open list (spellbook, belt). */
  const [barMenu, setBarMenu] = useState<Menu>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [log, setLog] = useState<LogLine[]>(() =>
    (props.resume?.log as LogLine[] | undefined) ?? [
      { id: 0, round: 1, tone: 'info', text: ref('log.start', { quest: questText(quest.id, 'title'), goal: questText(quest.id, 'goal') }) },
    ]
  );
  // the chronicle as saved with each step (the state above is what renders)
  const logRef = useRef(log);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const bannerId = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /** A dungeon event card drawn or a room's surprise, shown a few seconds while the step plays on. */
  const [bark, setBark] = useTransient<Bark>((b) => barkMs(t(b.key)));
  const [barker] = useState(() => createBarker((b) => settingsRef.current.voices && setBark(b), undefined, undefined, props.resume ? bossesInSight(props.start) : []));
  const [eventCard, setEventCard] = useTransient<EventCardState>(() => (settingsRef.current.fast ? 2600 : 3800));
  /** The Ash Tide as a playing step has moved it so far (null: as the state has it). */
  const [liveDread, setLiveDread] = useState<number | null>(null);
  /** Hover or touch tap inspector: tile, screen coords, and whether it was opened by touch. */
  const short = useShort();
  const [groundTip, setGroundTip] = useState<{ tile: number; x: number; y: number; touch?: boolean; why?: string } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const pointerType = useRef<string>('mouse');
  const rootRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useTransient<{ text: string; id: number }>((x) => Math.max(2600, x.text.length * 65));
  const [undoState, setUndoState] = useState<GameState | null>(null);
  const undoRef = useRef<GameState | null>(null);
  /** Ending the turn waits for a yes: what the hero could still do (an i18n key). */
  const [endConfirm, setEndConfirm] = useState<string | null>(null);
  const [choices, setChoices] = useState<DisambigOption[] | null>(null);
  /** Tap to confirm: the walk (its tile) waiting for a yes, and whoever stands at its end. */
  const [pendingMove, setPendingMove] = useState<{ tile: number; action: Action; met?: Met } | null>(null);
  /** The company walks together to a far place, round after round, until something happens or the player stops it. */
  const [travelling, setTravelling] = useState(false);
  const travelRef = useRef(false);
  const busy = playing || travelling;
  const [intro, setIntro] = useState(!props.resume && !(quest.world && quest.peaceful && props.start.facts?.length));
  const [menu, setMenu] = useState(false);
  /** The hero whose inventory is open (any hero can be looked at; only the active one uses items). */
  const [inventory, setInventory] = useState<HeroClass | null>(null);
  const [levelMap, setLevelMap] = useState(false);
  /** The trader (their id) the active hero is dealing with. */
  const [trade, setTrade] = useState<string | null>(null);
  /** The villager the active hero is talking with. */
  const [talk, setTalk] = useState<FolkId | null>(null);
  /** A delve hero's level choice: the hero it was opened for (the inventory, the developer tool), and the round it was put off in. */
  const [growFor, setGrowFor] = useState<HeroClass | null>(null);
  const [growLater, setGrowLater] = useState(0);
  /** The foes' turn is playing (the state keeps the heroes' phase until the whole step has played). */
  const [foesTurn, setFoesTurn] = useState(false);
  const rollRef = useRef<Extract<GameEvent, { t: 'roll' }> | null>(null);
  /** The last roll in words, kept until a while after the step has played. */
  const [diceCaption, setDiceCaption] = useTransient<string>(3500, busy);
  const [view, setView] = useState(0);
  const [chronicleOpen, setChronicleOpen] = useState(() => window.innerWidth >= 1536);
  const [coach, setCoach] = useState<CoachState>({ done: [], hidden: !settings.coach });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<(p: PickResult, kind: 'hover' | 'click') => void>(() => {});

  const showToastRef = useRef<(msg: string) => void>(() => {});
  const { world, tray, failed } = useWorld({
    canvas: canvasRef,
    tray: trayRef,
    state: sRef,
    settings,
    weather: weatherOver(props.start.questId, quest.biome, worldOf(props.campaign).day),
    onPick: (p, k) => pickRef.current(p, k),
    onContextLost: (lost) => {
      if (lost) showToastRef.current(t('err.contextLost'));
    },
  });

  // the setting's background, with the tide and a collapse already under way (a resumed quest)
  useEffect(() => {
    if (world.current) {
      const vis = visibleOf(sRef.current);
      const b = boardOfState(sRef.current);
      audio.setScene(quest.biome, {
        dread: dreadLevel(sRef.current),
        collapse: Boolean(sRef.current.collapse),
        boss: bossAudioLevel(sRef.current, vis, b.w),
      });
    }
    // once per quest, after the table is built
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------- derived
  const h = s.phase === 'heroes' ? activeHero(s) : null;
  const reach = useMemo(() => (h && h.alive && h.turn.rolled != null && h.turn.moveLeft > 0 ? reachable(s, h.id) : null), [s, h]);
  const spot = useMemo(() => nextSpot(s), [s]);
  useFollowHero(world, h, !busy && !intro);
  const targets = useMemo((): string[] => (h && mode ? modeTargets(s, h, mode) : []), [s, h, mode]);
  // a level's choice waits: the hero it was opened for, else (unless put off this round) the active hero, else the first
  const waiting = s.phase === 'heroes' ? s.heroes.filter((x) => x.alive && pendingPicks(x) > 0) : [];
  const grower = waiting.find((x) => x.id === growFor) ?? (growLater !== s.round ? (waiting.find((x) => x.id === s.active) ?? waiting[0]) : undefined);
  useBoardHighlights(world, { s, h, reach, mode, targets, hover: pendingMove?.tile ?? hover, busy });

  // what the foes in sight mean to do, over their heads and on the hero cards
  const plans = useMemo(() => (settings.plans && !busy ? foePlans(s) : NO_PLANS), [s, busy, settings.plans]);
  useEffect(() => world.current?.setPlans(plans), [world, plans]);

  const dealer = h && trade ? tradersNear(s, boardOfState(s), h).find((x) => x.id === trade) : undefined;
  const talker = h && talk && folkNear(s, boardOfState(s), h).some((f) => f.id === talk) ? talk : undefined;
  const meeting = Boolean(dealer || talker);

  // ---------------------------------------------------------------- feedback
  const showToast = useCallback(
    (text: string) => {
      setToast({ text, id: Date.now() });
    },
    [setToast]
  );
  showToastRef.current = showToast;

  const hooks = useMemo(
    () => ({
      sound: (n: string) => audio.play(n),
      dice: async (req: DiceRequest, hl?: DiceHighlight) => {
        const st = settingsRef.current;
        const d6 = req.find((r) => r.kind === 'd6');
        setDiceCaption(null);
        await tray.current?.roll(req, { fast: st.fast, reducedMotion: st.reducedMotion, shapes: st.shapes });
        if (d6 && d6.kind === 'd6') {
          // the die and the hero's speed: the steps on their card are the sum
          const r = rollRef.current;
          setDiceCaption(`${t('dice.move')} · ${r && r.die === d6.value && r.base ? `${r.die} + ${r.base} = ${r.total}` : d6.value}`);
        }
        if (hl) {
          tray.current?.highlight(hl.hits, 'hit');
          tray.current?.highlight(hl.blocks, 'block');
          // the engine's own damage (a critical adds to it; the developer tool's invulnerable heroes take none)
          const dmg = hl.damage ?? Math.max(0, hl.hits.length - hl.blocks.length);
          setDiceCaption(
            `${hl.crit ? `${t('fx.crit')} · ` : ''}${t('dice.hits', { n: hl.hits.length })} · ${t('dice.blocks', { n: hl.blocks.length })} → ${dmg ? t('dice.damage', { n: dmg }) : t('dice.noDamage')}`
          );
          await world.current?.wait(st.fast ? 0.25 : 0.5);
        }
      },
      banner: (text: string, tone: 'info' | 'danger' | 'victory') =>
        new Promise<void>((done) => {
          const st = settingsRef.current;
          const dur = st.reducedMotion ? 700 : st.fast ? 900 : 1400;
          const id = ++bannerId.current;
          setBanner({ text, tone, id, ms: dur });
          setTimeout(() => {
            // (a later banner may be up by now)
            setBanner((b) => (b?.id === id ? null : b));
            done();
          }, dur);
        }),
    }),
    [setDiceCaption, tray, world]
  );

  // ---------------------------------------------------------------- dispatch
  // gold gathered from the fallen, for the results (a resumed quest counts its saved chronicle)
  const tallyRef = useRef<Tally>(props.resume?.tally ?? { ...newTally(), ...(props.resume ? { partial: true } : {}) });
  const lootGold = useRef(props.resume ? lootGoldOf(log) : 0);
  const onOverRef = useRef(props.onOver);
  onOverRef.current = props.onOver;
  const onEndRef = useRef(props.onEnd);
  onEndRef.current = props.onEnd;
  const over = useCallback(
    (end: GameState): QuestEnd => {
      const won = end.phase === 'won';
      const gold = Math.max(0, end.heroes.reduce((a, hh) => a + (hh.alive ? hh.gold : 0), 0) - startGold.current);
      const result: QuestEnd = {
        state: end,
        won,
        stats: {
          rounds: end.round,
          gold: Math.max(0, gold),
          slain: end.monsters.filter((m) => !m.alive).length,
          fallen: end.heroes.filter((hh) => !hh.alive).length,
          loot: lootGold.current,
        },
        tally: tallyRef.current,
      };
      onOverRef.current?.(result);
      return result;
    },
    []
  );
  // the pause before the results; the player may leave the quest during it
  const endTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(endTimer.current), []);

  /** Plays a step's events on the board, then makes its state current and saves it. */
  const play = useCallback(
    async (prev: GameState, res: StepResult) => {
      const w = world.current;
      busyRef.current = true;
      setBusy(true);
      setMode(null);
      setBarMenu(null);
      const st = settingsRef.current;
      let round = prev.round;
      tally(tallyRef.current, res.events, res.state);
      for (const e of res.events) if (e.t === 'gather') lootGold.current += e.gold;
      const ended = res.state.phase === 'won' || res.state.phase === 'lost' ? over(res.state) : null;
      // the chronicle's memory of this step (an event card and the lines it leads to)
      const nar = newNarration();
      const told: string[] = [];
      const onEvent = (e: GameEvent) => {
        if (e.t === 'phase' && e.phase === 'heroes') round = e.round;
        // a turn is over (the next hero is up, or the enemies' or heroes' phase begins):
        // the dice of the last roll leave the tray
        if (e.t === 'select' || e.t === 'phase') {
          tray.current?.fadeOut(st.reducedMotion ? 0 : 450);
          setDiceCaption(null);
        }
        if (e.t === 'phase') setFoesTurn(e.phase === 'enemies');
        if (e.t === 'roll') rollRef.current = e;
        if (e.t === 'dread') setLiveDread(e.value);
        // what a quest's trigger tells: read out, and on screen though the chronicle may be shut
        if (e.t === 'message') {
          const key = messageKey(e.key, res.state.questId);
          // (two at once: both stay on screen, and are read in turn)
          told.push(t(key));
          setToast({ text: told.join(' '), id: Date.now() });
          if (told.length > 1) voice.then(key);
          else voice.say(key);
        }
        barker.hear(e, res.state);
        // an event card (a quiet one only makes a chronicle line) and a room's surprise
        if (e.t === 'dungeon' && e.card !== 'quiet') setEventCard({ id: Date.now(), kind: 'event', card: e.card as EventCardId });
        if (e.t === 'room') setEventCard({ id: Date.now(), kind: 'room', room: e.kind, hero: e.hero });
        // the warden fell: the place comes down (the top bar keeps a strip until everyone is out)
        if (e.t === 'collapse') void hooks.banner(t('hud.collapse'), 'danger');
        if (e.t === 'bossPhase') {
          audio.setBoss(2);
          voice.say(phaseKey(res.state.monsters.find((m) => m.id === e.id)?.name, 'misc.bossPhase'));
        }
        const lines = linesFor([e], res.state, round, nar);
        if (lines.length) {
          logRef.current = [...logRef.current.slice(1 - LOG_LINES), ...lines];
          setLog(logRef.current);
        }
        setCoach((c) => advanceCoach(c, e));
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
      sRef.current = res.state;
      setS(res.state);
      setLiveDread(null);
      setFoesTurn(false);
      busyRef.current = false;
      setBusy(false);
      // music follows danger
      const vis = visibleOf(res.state);
      const b = boardOfState(res.state);
      audio.setIntensity(res.state.monsters.some((m) => m.alive && m.aware && vis[m.y * b.w + m.x]) ? 1 : 0);
      audio.setBoss(bossAudioLevel(res.state, vis, b.w));
      // the tide's drone follows the Ash Tide's level
      audio.setDread(dreadLevel(res.state));
      if (ended) endTimer.current = window.setTimeout(() => onEndRef.current(ended), 900);
      else store?.save({ state: res.state, log: logRef.current, savedAt: Date.now(), startGold: startGold.current, tally: tallyRef.current });
    },
    [hooks, over, setDiceCaption, setEventCard, tray, world]
  );

  /** Carries out an action; its events (null: refused, or a step still plays). */
  const dispatch = useCallback(
    async (a: Action): Promise<GameEvent[] | null> => {
      if (busyRef.current) return null;
      setEndConfirm(null);
      setChoices(null);
      setPendingMove(null);
      setGroundTip(null);
      const prev = sRef.current;
      const res = step(prev, a);
      if (res.error) {
        showToast(t(res.error));
        audio.play('error');
        return null;
      }
      // Safe Undo Last Move: allow stepping back only after a pure movement with no discovery/events (disabled in Grimdark)
      if (DIFFICULTY_DEFS[difficultyOf(prev.difficulty)].allowUndo && a.a === 'move' && res.events.length > 0 && res.events.every((e) => e.t === 'step')) {
        undoRef.current = prev;
        setUndoState(prev);
      } else {
        undoRef.current = null;
        setUndoState(null);
      }
      await play(prev, res);
      return res.events;
    },
    [play, showToast]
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

  const undoMove = useCallback(() => {
    const prev = undoRef.current;
    if (!prev || busyRef.current || !DIFFICULTY_DEFS[difficultyOf(sRef.current.difficulty)].allowUndo) return;
    undoRef.current = null;
    setUndoState(null);
    sRef.current = prev;
    setS(prev);
    world.current?.sync(prev, visibleOf(prev));
    store?.save({ state: prev, log: logRef.current, savedAt: Date.now(), startGold: startGold.current, tally: tallyRef.current });
    audio.play('click');
  }, [store, world]);

  // the developer drawer (dev server only) runs its cheats through the same path
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    devBridge.game = {
      state: () => sRef.current,
      world: () => world.current,
      busy: () => busyRef.current,
      run: async (fn) => {
        if (busyRef.current) return 'busy';
        const prev = sRef.current;
        if (prev.phase === 'won' || prev.phase === 'lost') return 'the quest is over';
        const res = devStep(prev, fn);
        if (res.error) return res.error;
        await playRef.current(prev, res);
        return null;
      },
      openLevelUp: (id) => {
        setGrowLater(0);
        setGrowFor(id);
      },
    };
    // and the browser console (README): the table, the state, a won quest
    const globals = {
      __world: world.current,
      __state: () => sRef.current,
      __win: () => onEndRef.current(over({ ...structuredClone(sRef.current), phase: 'won' })),
    };
    Object.assign(window, globals);
    devBridge.changed();
    return () => {
      for (const k of Object.keys(globals)) delete (window as unknown as Record<string, unknown>)[k];
      devBridge.game = null;
      devBridge.pick = null;
      devBridge.changed();
    };
  }, [world]);
  useEffect(() => {
    if (import.meta.env.DEV) devBridge.changed();
  }, [s, busy]);

  // ---------------------------------------------------------------- picking
  /** Opens a trader's counter, if the active hero stands beside them. */
  const openTrade = useCallback((id?: string) => {
    const cur = sRef.current;
    if (busyRef.current || cur.phase !== 'heroes') return;
    const near = tradersNear(cur, boardOfState(cur), activeHero(cur));
    const met = id ? near.find((x) => x.id === id) : near[0];
    if (met) setTrade(met.id);
  }, []);
  /** Speaks with a villager, if the active hero stands beside them. */
  const openTalk = useCallback((id?: FolkId) => {
    const cur = sRef.current;
    if (busyRef.current || cur.phase !== 'heroes') return;
    const near = folkNear(cur, boardOfState(cur), activeHero(cur));
    const met = id ? near.find((x) => x.id === id) : near[0];
    if (met) setTalk(met.id);
  }, []);
  const meet = (met: Met) => ('trade' in met ? openTrade(met.trade) : openTalk(met.talk));

  /** Carries out a tap's action; a walk to someone's side ends in dealing with them. */
  const walk = async (a: Action, met?: Met) => {
    if (a.a === 'travel') await travel(a);
    else await dispatch(a);
    if (met) meet(met);
  };

  /**
   * A tap that could hurt or strand the company (a chandelier, a bridge, a barrel with a hero in its
   * blast): the first tap says what a second one would do.
   */
  const armed = useRef<{ id: string; at: number } | null>(null);
  const confirmTap = (piece: PieceState, action: Action) => {
    const a = armed.current;
    if (a && a.id === piece.id && Date.now() - a.at < 4000) {
      armed.current = null;
      void dispatch(action);
      return;
    }
    armed.current = { id: piece.id, at: Date.now() };
    const label = piece.type === 'barrel' ? t('act.attack') : t(`act.${interactKind(sRef.current, { id: piece.id, kind: piece.type })}`);
    showToast(t('hud.confirmTap', { act: label }));
  };

  pickRef.current = (p, kind) => {
    const cur = sRef.current;
    if (kind === 'hover') {
      setHover(p.tile);
      // ground with a rule of its own, on a tile the party has seen: its name and rule by the pointer
      const tile = p.tile;
      const ruled = tile != null && cur.explored[tile] === 1 && groundTipAt(cur, tile) != null;
      setGroundTip((g) => (!ruled ? null : g && g.tile === tile ? g : { tile: tile!, ...pointer.current }));
      return;
    }
    if (import.meta.env.DEV && devBridge.pick?.(p)) return;
    if (travelRef.current) return stopTravel();
    if (busyRef.current || cur.phase !== 'heroes' || intro || menu) return;
    const out = pickOutcome(cur, mode, targets, p);
    if (!out) {
      // Touch tap-to-inspect on non-actionable visible tiles
      if (pointerType.current !== 'mouse' && p.tile != null && cur.explored[p.tile] === 1 && groundTipAt(cur, p.tile) != null) {
        const foe = groundTipAt(cur, p.tile)!.foe;
        const why = foe && whyNothing(cur, mode, { ...p, figure: `monster:${foe.id}` });
        // the tip is about this one foe, not about any
        setGroundTip({ tile: p.tile, ...pointer.current, touch: true, why: why === 'err.noTarget' ? 'err.badTarget' : (why ?? undefined) });
      } else {
        setGroundTip(null);
        // a tap that does nothing says why
        const why = whyNothing(cur, mode, p);
        if (why) showToast(t(why));
      }
      return;
    }
    if ('dispatch' in out) {
      if ((out.dispatch.a === 'move' || out.dispatch.a === 'travel') && settingsRef.current.tapToConfirm) {
        const w = boardOfState(cur).w;
        const ti = out.dispatch.y * w + out.dispatch.x;
        if (pendingMove?.tile !== ti) {
          setPendingMove({ tile: ti, action: out.dispatch, met: out.met });
          audio.play('click');
          return;
        }
        setPendingMove(null);
      }
      if (out.say) showToast(exitWord(cur, out.say));
      void walk(out.dispatch, out.met);
    } else if ('met' in out) {
      audio.play('click');
      meet(out.met);
    } else if ('tip' in out) setGroundTip({ tile: out.tip, ...pointer.current, touch: true });
    else if ('choose' in out) {
      const hh = activeHero(cur);
      const list = useChoices(cur, hh).filter((c) => out.choose.includes(c.id));
      if (list.length === 1) void dispatch(list[0].action);
      else if (list.length > 1) {
        setChoices(list);
        audio.play('click');
      }
    } else if ('confirm' in out) confirmTap(out.confirm, out.action);
    else if ('cancelMode' in out) setMode(null);
    else {
      showToast(exitWord(cur, out.toast));
      if (out.error) audio.play('error');
    }
  };

  // ---------------------------------------------------------------- actions
  const refused = useCallback(
    (reason: string) => {
      if (reason) showToast(reason);
      audio.play('error');
    },
    [showToast]
  );
  const act = useCallback(
    (name: ActId) => {
      const cur = sRef.current;
      if (busyRef.current || travelRef.current || cur.phase !== 'heroes') return;
      const hh = activeHero(cur);
      // a key pressed for what is not possible now (its button is greyed out, or not there)
      const refuse = (err: string) => refused(t(err));
      audio.play('click');
      switch (name) {
        case 'roll':
          void dispatch({ a: 'roll' });
          break;
        case 'attack': {
          // a lone foe is struck at once; a barrel is always picked on the board (its blast is wide)
          const tg = [...attackTargets(cur, hh).map((m) => m.id), ...pieceTargets(cur, hh)];
          if (!canAct(cur, hh)) refuse('err.acted');
          else if (!tg.length) refuse('err.noTarget');
          else if (tg.length === 1 && !pieceById(cur, tg[0])) void dispatch({ a: 'attack', target: tg[0] });
          else setMode((m) => (m?.kind === 'attack' ? null : { kind: 'attack' }));
          break;
        }
        case 'skill':
          if (SKILLS[HEROES[hh.cls].skill].target === 'self') void dispatch({ a: 'skill' });
          else if (!skillTargets(cur, hh).length) refuse(hh.usedSkill ? 'err.skillUsed' : 'err.noTarget');
          else {
            const { skill } = HEROES[hh.cls];
            setMode((m) => (m?.kind === 'skill' ? null : { kind: 'skill', skill }));
          }
          break;
        case 'undo':
          undoMove();
          break;
        case 'trade':
          openTrade();
          break;
        case 'talk':
          openTalk();
          break;
        case 'depart':
          void dispatch({ a: 'depart' });
          break;
        case 'treasure':
          void dispatch({ a: 'searchTreasure' });
          break;
        case 'traps':
          void dispatch({ a: 'searchTraps' });
          break;
        case 'use': {
          const opts = useChoices(cur, hh);
          if (opts.length === 1) void dispatch(opts[0].action);
          else if (opts.length > 1) setChoices(opts);
          else refuse('err.cannotInteract');
          break;
        }
        case 'door': {
          const opts = doorChoices(cur, hh);
          if (opts.length === 1) void dispatch(opts[0].action);
          else if (opts.length > 1) setChoices(opts);
          else refuse('err.doorFar');
          break;
        }
        case 'bash': {
          const opts = bashChoices(cur, hh);
          if (opts.length === 1) void dispatch(opts[0].action);
          else if (opts.length > 1) setChoices(opts);
          else refuse('err.noBash');
          break;
        }
        case 'drink':
          void dispatch({ a: 'drink' });
          break;
        case 'holy': {
          const tg = holyWaterTargets(cur, hh);
          if (tg.length === 1) void dispatch({ a: 'holyWater', target: tg[0] });
          else setMode({ kind: 'holy' });
          break;
        }
        case 'end': {
          const left = leftUndone(cur, hh);
          if (left && !endConfirm) {
            setEndConfirm(left);
            return;
          }
          setEndConfirm(null);
          void dispatch({ a: 'end' });
          break;
        }
      }
    },
    [dispatch, endConfirm, openTalk, openTrade, refused, undoMove]
  );

  const cast = useCallback(
    (spell: SpellId) => {
      const cur = sRef.current;
      const hh = activeHero(cur);
      const tg = spellTargets(cur, hh, spell);
      audio.play('click');
      if (tg.length === 1 && (tg[0] === hh.id || heroSpells(hh).find((x) => x.id === spell)?.target === 'self')) {
        void dispatch({ a: 'cast', spell, target: tg[0] === hh.id ? hh.id : undefined });
        return;
      }
      setMode({ kind: 'spell', spell });
    },
    [dispatch]
  );

  /** A belt item: one used on the hero acts at once, the others ask for a target (a lone foe is taken at once). */
  const applyBelt = useCallback(
    (item: BeltItem) => {
      const cur = sRef.current;
      if (busyRef.current || cur.phase !== 'heroes') return;
      const hh = activeHero(cur);
      audio.play('click');
      const err = canUse(cur, hh, item);
      if (err) {
        showToast(t(beltError(item, err)));
        audio.play('error');
        return;
      }
      const { aim } = BELT_UI[item];
      if (aim === 'self') {
        void dispatch({ a: 'use', item });
        return;
      }
      if (aim === 'foe') {
        const tg = beltTargets(cur, hh, item);
        if (tg.length === 1) {
          void dispatch({ a: 'use', item, target: tg[0] });
          return;
        }
      }
      setMode({ kind: 'belt', item });
    },
    [dispatch, showToast]
  );

  /** A find of the pack: used on the hero at once, or aimed (a lone foe is taken at once). */
  const applyFind = useCallback(
    (find: FindId) => {
      const cur = sRef.current;
      if (busyRef.current || cur.phase !== 'heroes') return;
      const hh = activeHero(cur);
      const err = canUseFind(cur, hh, find);
      if (err) {
        showToast(t(err));
        audio.play('error');
        return;
      }
      audio.play('click');
      const aim = useRule(find)!.aim;
      const tg = findTargets(cur, hh, find);
      if (aim === 'self') void dispatch({ a: 'useFind', find });
      else if (aim === 'foe' && tg.length === 1) void dispatch({ a: 'useFind', find, target: tg[0] });
      else setMode({ kind: 'find', find });
    },
    [dispatch, showToast]
  );

  const selectHero = useCallback(
    (id: HeroClass) => {
      if (busyRef.current || travelRef.current) return;
      const cur = sRef.current;
      if (cur.active === id) {
        // a second tap on the selected hero opens their inventory
        const hh = activeHero(cur);
        world.current?.focus(hh.x, hh.y);
        setInventory(id);
        return;
      }
      void dispatch({ a: 'select', hero: id });
    },
    [dispatch, world]
  );

  const nextView = useCallback(() => {
    setView((v) => {
      const n = (v + 1) % VIEWS.length;
      world.current?.setView(VIEWS[n]);
      return n;
    });
  }, [world]);

  // the same functions at every render: a pointer crossing the board leaves the bars alone (memo)
  const leaveMode = useCallback(() => setMode(null), []);
  const bar = useMemo(
    () => ({
      onTide: () => setCoach((c) => coachDone(c, 'tide')),
      onMenu: () => setMenu(true),
      onInventory: () => setInventory(sRef.current.active),
      onMap: () => setLevelMap(true),
      onChronicle: () => setChronicleOpen((v) => !v),
    }),
    []
  );

  // ---------------------------------------------------------------- keyboard
  // the open list as the player sees it (the belt shows only with something in it)
  const listShown = h != null && (barMenu === 'spells' || (barMenu === 'belt' && BELT_ITEMS.some((it) => beltCount(h, it) > 0)));
  useGameKeys({
    blocked: intro || menu,
    world,
    act,
    selectHero,
    nextView,
    undo: undoMove,
    inventory: bar.onInventory,
    levelMap: bar.onMap,
    toggle: (list) => {
      if (busyRef.current) return;
      setMode(null);
      setBarMenu((v) => (v === list ? null : list));
    },
    escape: () => {
      if (travelRef.current) return stopTravel();
      if (choices) setChoices(null);
      else if (endConfirm) setEndConfirm(null);
      else if (pendingMove != null) setPendingMove(null);
      else if (listShown) setBarMenu(null);
      else if (mode) setMode(null);
      else setMenu(true);
    },
  });

  // ---------------------------------------------------------------- coach
  const tip = quest.tutorial && !coach.hidden && settings.coach && !intro ? coachTip(s, coach, matchMedia('(pointer: coarse)').matches) : null;

  if (failed) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="forge-ui f-panel max-w-md p-6">
          <p className="mb-4">{t('misc.noWebgl')}</p>
          <button className="f-btn f-btn-ember" autoFocus onClick={props.onExit}>
            {t('menu.back')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className="relative h-full w-full overflow-hidden bg-ink select-none"
      onPointerDownCapture={(e) => {
        pointerType.current = e.pointerType;
        const r = rootRef.current!.getBoundingClientRect();
        pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      }}
      onPointerMoveCapture={(e) => {
        // before the board's own listener, so a hover knows where the pointer is
        if (e.pointerType !== 'mouse') return;
        pointerType.current = 'mouse';
        const r = rootRef.current!.getBoundingClientRect();
        pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      }}
    >
      <div className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label={questT(quest.id, 'title')} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />

      <TopBar
        state={s}
        dread={liveDread ?? s.dread ?? 0}
        {...bar}
        chronicleOpen={chronicleOpen}
        onView={nextView}
        view={VIEWS[view]}
      />

      <HeroCards state={s} busy={busy} foes={foesTurn} plans={plans} onSelect={selectHero} />

      {chronicleOpen && <Chronicle lines={log} calm={quest.peaceful} onClose={() => setChronicleOpen(false)} />}

      <div
        className="pointer-events-none absolute right-2 flex flex-col items-end gap-1 sm:right-4"
        style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px))' }}
      >
        <div ref={trayRef} className="h-[6.5rem] w-[13.75rem] sm:h-[7.5rem] sm:w-[16.25rem]" aria-hidden="true" />
        {diceCaption && (
          <p className="dice-caption forge-ui f-plate f-num px-4 py-1.5 text-[0.8rem] tracking-[0.06em] text-[#ffd9a0]" role="status">
            {diceCaption}
          </p>
        )}
      </div>

      <ActionBar
        state={s}
        busy={busy}
        foes={foesTurn}
        mode={mode}
        canUndo={Boolean(DIFFICULTY_DEFS[difficultyOf(s.difficulty)].allowUndo && undoState && !busy && s.phase === 'heroes')}
        onAct={act}
        onCast={cast}
        onBelt={applyBelt}
        onCancel={leaveMode}
        onRefused={refused}
        menu={barMenu}
        setMenu={setBarMenu}
      />

      {choices && !busy && (
        <AskBar label={t('hud.chooseTarget')} column>
          <div className="flex items-center justify-between gap-3">
            <span className="f-kicker !text-[0.66rem]">{t('hud.chooseTarget')}</span>
            <button className="f-ghost" aria-label={t('hud.cancel')} onClick={() => setChoices(null)}>
              <Icon name="close" size={15} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {choices.map((opt, i) => (
              <button
                key={opt.id}
                autoFocus={i === 0}
                className="f-btn !min-h-11 !px-3 !text-[0.8rem]"
                onMouseEnter={() => setHover(opt.tile)}
                onMouseLeave={() => setHover(null)}
                onClick={() => {
                  setChoices(null);
                  void dispatch(opt.action);
                }}
              >
                <span className="text-[#e8c27a]">{opt.dir}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </AskBar>
      )}

      {pendingMove != null && h && !busy && (
        <ConfirmBar
          text={t('hud.confirmMove')}
          yes={t('hud.confirmMoveYes')}
          no={t('hud.cancel')}
          onNo={() => setPendingMove(null)}
          onYes={() => {
            void walk(pendingMove.action, pendingMove.met);
          }}
        />
      )}

      {travelling && (
        <AskBar label={t('hud.travelling')}>
          <span>{t('hud.travelling')}</span>
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem] whitespace-nowrap" onClick={stopTravel}>
            {t('hud.travelStop')}
          </button>
        </AskBar>
      )}

      {endConfirm && h && !busy && (
        <ConfirmBar
          alert
          text={t(endConfirm, { hero: t(`hero.${h.id}.name`) })}
          yes={t('hud.endConfirmYes')}
          no={t('hud.endConfirmNo')}
          onNo={() => setEndConfirm(null)}
          onYes={() => {
            setEndConfirm(null);
            void dispatch({ a: 'end' });
          }}
        />
      )}

      {/* (a question over the action bar and the foes' turn come before any lesson) */}
      {/* a phone on its side has no room for the lesson and a tip */}
      {tip && !(short && groundTip?.touch) && !foesTurn && !endConfirm && !choices && pendingMove == null && <Coach tip={tip} onHide={() => setCoach((c) => ({ ...c, hidden: true }))} />}

      {/* (never beside a question or while a target is picked) */}
      {spot && !busy && !intro && !menu && !mode && !endConfirm && !choices && pendingMove == null && !travelling && !levelMap && !inventory && !meeting && !s.offer && !grower && <GoalPointer spot={spot} world={world} />}

      {toast && (
        <div
          key={toast.id}
          className="forge-ui f-plate anim-rise pointer-events-none absolute left-1/2 z-40 w-max max-w-[min(32rem,calc(100vw-24px))] -translate-x-1/2 px-5 py-2.5 text-center text-[0.95rem] text-balance text-[#eadbbf]"
          style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + 28px)' }}
          role="alert"
        >
          {toast.text}
        </div>
      )}

      {banner && <Banner banner={banner} />}
      {bark && <Bubble bark={bark} world={world} />}
      {eventCard && <EventCard card={eventCard} />}
      {groundTip && !busy && (
        <GroundTip
          state={s}
          tip={groundTip}
          plans={plans}
          spell={mode?.kind === 'spell' ? mode.spell : undefined}
          onDismiss={() => setGroundTip(null)}
          onScreen={(x, y) => world.current?.tileOnScreen(x, y) ?? null}
        />
      )}

      {intro && (
        <QuestIntro
          questId={quest.id}
          state={s}
          onBegin={() => {
            setIntro(false);
            barker.speak('start', s.active);
            audio.play('select');
          }}
        />
      )}
      {levelMap && !intro && !menu && (
        <LevelMap
          state={s}
          onClose={() => setLevelMap(false)}
          onFocus={(x, y) => {
            world.current?.focus(x, y);
            setLevelMap(false);
          }}
        />
      )}
      {inventory && !intro && !menu && (
        <Inventory
          state={s}
          hero={inventory}
          busy={busy}
          onSwitch={setInventory}
          onClose={() => setInventory(null)}
          onUse={(what: InventoryUse) => {
            setInventory(null);
            if (what === 'drink' || what === 'holy') act(what);
            else applyBelt(what);
          }}
          finds={{
            wear: (hero, find) => void dispatch({ a: 'wearFind', hero, find }),
            shed: (hero, slot) => void dispatch({ a: 'shedFind', hero, slot }),
            give: (hero, to, find) => void dispatch({ a: 'giveFind', hero, to, find }),
            use: (find) => {
              setInventory(null);
              applyFind(find);
            },
          }}
          onGrow={(id) => {
            setInventory(null);
            setGrowFor(id);
          }}
        />
      )}

      {dealer && h && !intro && !menu && (
        <TradePanel
          state={s}
          hero={h.id}
          trader={dealer}
          busy={busy}
          onBuy={(offer) => void dispatch({ a: 'buy', hero: h.id, trader: dealer.id, offer })}
          onSell={async (list) => {
            for (const goods of list) await dispatch({ a: 'sell', hero: h.id, trader: dealer.id, goods });
          }}
          onClose={() => setTrade(null)}
        />
      )}

      {talker && h && !intro && !menu && (
        <TalkPanel key={talker} state={s} hero={h} folk={talker} busy={busy} onAnswer={(node, reply) => dispatch({ a: 'talk', hero: h.id, folk: talker, node, reply })} onClose={() => setTalk(null)} />
      )}

      {/* a trinket offer waits for the step's animation, and for the menu, the panels and the map to close */}
      {s.offer && s.phase === 'heroes' && !busy && !intro && !menu && !inventory && !levelMap && !meeting && (
        <TrinketOffer
          key={s.offer.options.join()}
          offer={s.offer}
          worn={heroById(s, s.offer.hero).trinket}
          onPick={(trinket) => {
            audio.play(trinket ? 'select' : 'click');
            void dispatch({ a: 'pick', trinket });
          }}
        />
      )}

      {/* a delve hero's level choice, at a calm moment: after the step, with no trinket offer or panel open */}
      {grower && !s.offer && !busy && !intro && !menu && !inventory && !levelMap && !meeting && (
        <LevelUpChoice
          key={`${grower.id}-${grower.growth!.picks.length}`}
          hero={grower}
          onPick={(gain) => {
            audio.play('select');
            void dispatch({ a: 'grow', hero: grower.id, gain });
          }}
          onLater={() => {
            setGrowFor(null);
            setGrowLater(s.round);
          }}
        />
      )}

      {menu && (
        <GameMenu
          onResume={() => setMenu(false)}
          onHelp={() => {
            setMenu(false);
            props.onHelp();
          }}
          onSettings={() => {
            setMenu(false);
            props.onSettings();
          }}
          onLeave={() => {
            audio.stopMusic();
            props.onExit();
          }}
        />
      )}
    </div>
  );
}
