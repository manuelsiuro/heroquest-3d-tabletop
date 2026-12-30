import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isLesson } from '../../content/reckoning';
import { weatherOver } from '../../content/world/weather';
import { foePlans, type FoePlan } from '../../engine/ai';
import type { Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import { guardShoots } from '../../engine/guard';
import { unread } from '../../engine/logbook';
import { activeHero, beltCount, boardOfState, foesInSight, questOf, reachable } from '../../engine/queries';
import { disarmer } from '../../engine/travel';
import { BELT_ITEMS, type GameState, type HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import type { QuestSave, QuestStore } from '../../game/saves';
import { updateSettings, useSettings } from '../../game/settings';
import { omenSigns } from '../../render/scene/omenSigns';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useDevice } from '../components/device';
import type { CameraView, PickResult } from '../../render/scene/world';
import { takeStart } from '../barks';
import { ActionBar } from '../hud/ActionBar';
import type { Menu } from '../hud/heroButtons';
import { Banner } from '../hud/Banner';
import { Bubble } from '../hud/Bubble';
import { Chronicle } from '../hud/Chronicle';
import { advanceCoach, Coach, coachDone, coachTip, guardMoment, type CoachState } from '../hud/Coach';
import { AskBar, ConfirmBar } from '../hud/ConfirmBar';
import { EventCard } from '../hud/EventCard';
import { FolkNames, nearestFolk } from '../hud/FolkNames';
import { GoalPointer, useFollowHero } from '../hud/GoalPointer';
import { GroundTip } from '../hud/GroundTip';
import { OmenBar } from '../hud/OmenBar';
import { HeroCards } from '../hud/HeroCards';
import { QuestIntro } from '../hud/QuestIntro';
import { TopBar } from '../hud/TopBar';
import { useShort } from '../stage/menuStage';
import { openAir } from '../../content/world/openAir';
import { questT } from '../text';
import { ChoiceBar } from './game/ChoiceBar';
import type { DisambigOption } from './game/disambiguate';
import { GamePanels } from './game/GamePanels';
import { nextSpot } from './game/goal';
import { untried } from '../camp/untried';
import { mayGuard } from './game/leftUndone';
import { modeAction, modeTargets, type Mode } from './game/modes';
import { startTableAudio } from './game/tableAudio';
import { useBoardHighlights } from './game/useBoardHighlights';
import { useDevLink } from './game/useDevLink';
import { useGameKeys } from './game/useGameKeys';
import { useOrders } from './game/useOrders';
import { usePanels } from './game/usePanels';
import { usePicking, type GroundTipAt, type PendingMove } from './game/usePicking';
import type { UseBoard } from './game/board';
import type { RemoteQuest } from './game/remote';
import { SharedMark } from './game/SharedMark';
import type { QuestEnd } from './game/questEnd';
import { useQuestPlay } from './game/useQuestPlay';

const NO_PLANS: readonly FoePlan[] = [];
const VIEWS: CameraView[] = ['table', 'iso', 'top', 'hero'];

export function Game(props: {
  /** What it is played on (Game3d.tsx: the 3D table). */
  board: UseBoard;
  /** The game as it begins (App makes it, so that its figures are loaded first), or as it was saved. */
  start: GameState;
  campaign: Campaign;
  resume: QuestSave | null;
  /** Where the game is kept as it goes (null, a scenario of the library: nowhere). */
  store: QuestStore | null;
  /** The table it is played at with others (alone: none). */
  remote?: RemoteQuest;
  onExit(): void;
  /** The quest is won or lost: called at once, before its last action plays on the table (which the player may leave). */
  onOver?(end: QuestEnd): void;
  /** The table is still again: time for the results. */
  onEnd(end: QuestEnd): void;
  /** Opens the company's logbook over the quest as it stands (none: this company keeps none). */
  onLog?(s: GameState): void;
  onHelp(): void;
  onSettings(): void;
}) {
  const lang = useLang();
  /** On a wall nobody touches it: no actions, and the view goes with whoever acts. */
  const device = useDevice();
  const wall = device === 'wall';
  const settings = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const quest = questOf(props.start);
  const [mode, setMode] = useState<Mode>(null);
  /** The action bar's open list (spellbook, belt). */
  const [barMenu, setBarMenu] = useState<Menu>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [groundTip, setGroundTip] = useState<GroundTipAt | null>(null);
  /** Ending the turn waits for a yes: what the hero could still do (an i18n key). */
  const [endConfirm, setEndConfirm] = useState<string | null>(null);
  /** Standing guard waits for a yes, its tiles lit on the board. */
  const [guarding, setGuarding] = useState(false);
  const [choices, setChoices] = useState<DisambigOption[] | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [view, setView] = useState(0);
  const [chronicleOpen, setChronicleOpen] = useState(() => window.innerWidth >= 1536);
  const [coach, setCoach] = useState<CoachState>({ done: settings.guardTold ? ['guard'] : [], hidden: !settings.coach });
  /** The lesson about standing guard was on screen: the end of the round retires it for good. */
  const guardLesson = useRef(false);
  const short = useShort();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  /** What the board tells, answered by the hooks below. */
  const fromBoard = useRef<{ onPick(p: PickResult, kind: 'hover' | 'click'): void; say(text: string): void }>({ onPick: () => {}, say: () => {} });
  const { board: useBoard } = props;
  const { world, tray, failed, play } = useBoard({
    canvas: canvasRef,
    tray: trayRef,
    start: props.start,
    settings,
    weather: weatherOver(props.start.questId, quest.biome, worldOf(props.campaign).day),
    onPick: (p, k) => fromBoard.current.onPick(p, k),
    onContextLost: (lost) => {
      if (lost) fromBoard.current.say(t('err.contextLost'));
    },
  });

  useEffect(() => {
    if (world.current) startTableAudio(props.start, quest.biome);
    // once per quest, after the table is built
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { s, busy, travelling, log, canUndo, feedback, table } = useQuestPlay({
    start: props.start,
    campaign: props.campaign,
    resume: props.resume,
    store: props.store,
    remote: props.remote,
    settings: settingsRef,
    world,
    tray,
    onBoard: play,
    onOrder: () => {
      setEndConfirm(null);
      setGuarding(false);
      setChoices(null);
      setPendingMove(null);
      setGroundTip(null);
    },
    onStep: () => {
      setMode(null);
      setBarMenu(null);
    },
    onEvent: (e) => {
      setCoach((c) => advanceCoach(c, e));
      if (!settingsRef.current.guardTold && (e.t === 'guard' || (e.t === 'phase' && guardLesson.current))) updateSettings({ guardTold: true });
    },
    onOver: props.onOver,
    onEnd: props.onEnd,
  });
  const { dispatch, stopTravel } = table;

  const { remote } = props;
  // (with others at the table, the heroes of this player may all have had their turn, or be nobody)
  const idle = remote !== undefined && (!remote.mine.includes(s.active) || activeHero(s).turn.done);
  const h = s.phase === 'heroes' && !idle ? activeHero(s) : null;
  const panels = usePanels(table, s, h, !props.resume && !(quest.world && quest.peaceful && props.start.facts?.length));
  const { intro, covered, setInventory, setLevelMap, setMenu } = panels;
  const reach = useMemo(() => (h && h.alive && h.turn.rolled != null && h.turn.moveLeft > 0 ? reachable(s, h.id) : null), [s, h]);
  const spot = useMemo(() => nextSpot(s), [s]);
  useFollowHero(world, h ?? (wall && s.phase === 'heroes' ? activeHero(s) : null), !busy && !intro, wall);
  // the table has begun: whoever still reads the first page on their phone keeps nobody waiting
  const { setIntro } = panels;
  useEffect(() => {
    if (wall && busy) setIntro(false);
  }, [wall, busy, setIntro]);
  // the eyes are on the shared screen: a phone says by itself that it is its player's turn (iPhones cannot),
  // once a round: `busy` comes and goes with every step at the table
  const calls = device === 'hand' && !quest.peaceful && h !== null && !busy;
  const calledFor = useRef<number | null>(null);
  useEffect(() => {
    if (!calls || calledFor.current === s.round) return;
    calledFor.current = s.round;
    navigator.vibrate?.(70);
  }, [calls, s.round]);
  // into a village: the view opens on the company and the villager nearest to it
  useEffect(() => {
    const near = quest.peaceful && !intro && !props.resume ? nearestFolk(props.start) : undefined;
    if (!near) return;
    const from = activeHero(props.start);
    // half way, with the company still in view on a narrow phone
    const half = (d: number, most: number) => Math.max(-most, Math.min(most, d / 2));
    world.current?.focus(from.x + half(near.x - from.x, 2.2), from.y + half(near.y - from.y, 3));
    // once, as the company arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro]);
  const targets = useMemo((): string[] => (h && mode ? modeTargets(s, h, mode) : []), [s, h, mode]);
  useBoardHighlights(world, { s, h, reach, mode, targets, hover: pendingMove?.tile ?? (groundTip?.strike ? groundTip.tile : hover), guarding, busy });

  // what the foes in sight mean to do, over their heads and on the hero cards
  const plans = useMemo(() => (settings.plans && !busy ? foePlans(s) : NO_PLANS), [s, busy, settings.plans]);
  useEffect(() => world.current?.setPlans(plans), [world, plans]);

  // the moves the bosses announce, and what they resist: part of the rules, so always shown
  const signs = useMemo(() => (lang ? omenSigns(s) : []), [s, lang]);
  useEffect(() => {
    if (!busy) world.current?.setOmens(signs);
  }, [world, signs, busy]);

  useDevLink({ world, table, openLevelUp: panels.reopenGrowth, onEnd: props.onEnd }, [s, busy]);

  // the same functions at every render: a pointer crossing the board leaves the bars alone (memo)
  const leaveMode = useCallback(() => setMode(null), []);
  const bar = useMemo(
    () => ({
      onTide: () => setCoach((c) => coachDone(c, 'tide')),
      onMenu: () => setMenu(true),
      onInventory: () => setInventory(table.state().active),
      onMap: () => setLevelMap(true),
      onChronicle: () => setChronicleOpen((v) => !v),
    }),
    [setInventory, setLevelMap, setMenu, table]
  );
  const { onLog, campaign } = props;
  const logOpener = useMemo(() => (onLog && !untried(campaign) ? { unread: unread(campaign, s.facts), onOpen: () => onLog(table.state()) } : undefined), [onLog, campaign, s.facts, table]);
  const nextView = useCallback(() => {
    setView((v) => {
      const n = (v + 1) % VIEWS.length;
      world.current?.setView(VIEWS[n]);
      return n;
    });
  }, [world]);
  const selectHero = useCallback(
    (id: HeroClass) => {
      if (table.busy() || table.travelling()) return;
      const cur = table.state();
      if (cur.active === id) {
        // a second tap on the selected hero opens their inventory
        const hh = activeHero(cur);
        world.current?.focus(hh.x, hh.y);
        setInventory(id);
        return;
      }
      // another player's hero: only to look at
      if (!table.mine(id)) {
        const theirs = cur.heroes.find((x) => x.id === id)!;
        world.current?.focus(theirs.x, theirs.y);
        setInventory(id);
        return;
      }
      void dispatch({ a: 'select', hero: id });
    },
    [dispatch, setInventory, table, world]
  );

  const { onPick, walk, strike, pointerProps } = usePicking(table, {
    root: rootRef,
    settings: settingsRef,
    mode,
    targets,
    blocked: covered,
    pendingMove,
    groundTip,
    setHover,
    setGroundTip,
    setPendingMove,
    setChoices,
    leaveMode,
    meet: panels.meet,
  });
  const orders = useOrders(table, { setMode, setChoices, endConfirm, setEndConfirm, guarding, setGuarding, openTrade: panels.openTrade, openTalk: panels.openTalk, strike });
  fromBoard.current = {
    onPick: (p, kind) => {
      if (wall) return;
      if (!remote?.marking || kind !== 'click' || p.tile == null) return onPick(p, kind);
      const { w } = boardOfState(s);
      remote.onMark(p.tile % w, Math.floor(p.tile / w));
    },
    say: table.showToast,
  };

  // the open list as the player sees it (the belt shows only with something in it)
  const listShown = h != null && (barMenu === 'spells' || (barMenu === 'belt' && BELT_ITEMS.some((it) => beltCount(h, it) > 0)));
  useGameKeys({
    blocked: covered || wall,
    world,
    act: orders.act,
    selectHero,
    nextView,
    undo: table.undoMove,
    inventory: bar.onInventory,
    levelMap: bar.onMap,
    toggle: (list) => {
      if (table.busy()) return;
      setMode(null);
      setBarMenu((v) => (v === list ? null : list));
    },
    escape: () => {
      if (table.travelling()) return stopTravel();
      if (choices) setChoices(null);
      else if (endConfirm) setEndConfirm(null);
      else if (guarding) setGuarding(false);
      else if (pendingMove) setPendingMove(null);
      else if (groundTip?.strike) setGroundTip(null);
      else if (listShown) setBarMenu(null);
      else if (mode) setMode(null);
      else setMenu(true);
    },
  });

  if (failed) return <NoTable onBack={props.onExit} />;

  const { banner, bark, eventCard, toast, diceCaption, foesTurn } = feedback;
  /** A question stands over the action bar. */
  const question = Boolean(endConfirm || guarding || choices || pendingMove);
  const asking = question || Boolean(groundTip?.strike);
  // the lessons belong to the first quest; Guard's comes once, wherever its moment does
  const tip = coach.hidden || !settings.coach || intro || idle || wall ? null : isLesson(quest, s) ? coachTip(s, coach, matchMedia('(pointer: coarse)').matches) : !settings.guardTold && guardMoment(s) ? 'guard' : null;
  if (tip === 'guard') guardLesson.current = true;

  return (
    <div ref={rootRef} data-board className="relative h-full w-full overflow-hidden bg-ink select-none" {...pointerProps}>
      <div className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label={questT(quest.id, 'title')} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />

      <TopBar state={s} dread={feedback.liveDread ?? s.dread ?? 0} {...bar} chronicleOpen={chronicleOpen} onView={nextView} view={VIEWS[view]} log={logOpener} />
      <HeroCards state={s} busy={busy} foes={foesTurn} plans={plans} onSelect={selectHero} owner={remote?.owner} onAhead={(!wall && !busy && s.phase === 'heroes' && foesInSight(s) && remote?.ahead(s)) || undefined} />
      {!busy && (
        <OmenBar
          state={s}
          onTell={(m) => {
            const tile = m.y * boardOfState(s).w + m.x;
            world.current?.focus(m.x, m.y);
            setGroundTip((g) => (g?.tile === tile ? null : { tile, x: innerWidth / 2, y: innerHeight / 2, touch: true, panel: true }));
          }}
        />
      )}
      {chronicleOpen && <Chronicle lines={log} calm={quest.peaceful} onClose={() => setChronicleOpen(false)} />}

      <div
        className="pointer-events-none absolute right-2 flex flex-col items-end gap-1 sm:right-4"
        style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px))' }}
      >
        <div ref={trayRef} hidden={device === 'hand'} className="h-[6.5rem] w-[13.75rem] sm:h-[7.5rem] sm:w-[16.25rem]" aria-hidden="true" />
        {diceCaption && (
          <p className="dice-caption forge-ui f-plate f-num px-4 py-1.5 text-[0.8rem] tracking-[0.06em] text-[#ffd9a0]" role="status">
            {diceCaption}
          </p>
        )}
      </div>

      {!wall && <ActionBar
        state={s}
        busy={busy || idle}
        foes={foesTurn}
        mode={mode}
        targets={targets}
        onConfirm={(target) => mode && void dispatch(modeAction(mode, target, boardOfState(s).w))}
        canUndo={canUndo}
        onAct={orders.act}
        onCast={orders.cast}
        onBelt={orders.applyBelt}
        onCancel={leaveMode}
        onRefused={orders.refused}
        menu={barMenu}
        setMenu={setBarMenu}
      />}

      {choices && !busy && <ChoiceBar choices={choices} onHover={setHover} onPick={(a) => void dispatch(a)} onClose={() => setChoices(null)} />}
      {pendingMove && h && !busy && (
        <ConfirmBar
          text={t('hud.confirmMove')}
          yes={t('hud.confirmMoveYes')}
          no={t('hud.cancel')}
          onNo={() => setPendingMove(null)}
          onYes={() => void walk(pendingMove.action, pendingMove.met)}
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
      {remote && idle && !busy && !travelling && s.phase === 'heroes' && (
        <p className="forge-ui f-plate pointer-events-none absolute left-1/2 z-30 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 px-4 py-2 text-center text-[0.9rem] text-[#f0dcb4]" style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + 12px)' }} role="status">
          {remote.waitsFor(s)}
        </p>
      )}
      {remote?.mark && <SharedMark key={remote.mark.id} mark={remote.mark} world={world} />}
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
          other={mayGuard(s, h) ? { label: t('act.guard'), icon: 'guard', onClick: () => orders.act('guard') } : undefined}
        />
      )}
      {guarding && h && !busy && (
        <ConfirmBar text={t(guardShoots(h) ? 'hud.guardAsk.shoot' : 'hud.guardAsk', { hero: t(`hero.${h.id}.name`) })} yes={t('act.guard')} no={t('hud.cancel')} onNo={() => setGuarding(false)} onYes={() => orders.act('guard')} />
      )}

      {/* (a question over the action bar and the foes' turn come before any lesson) */}
      {/* a phone on its side has no room for the lesson and a tip */}
      {tip && !(short && groundTip?.touch) && !foesTurn && !asking && <Coach tip={tip} hero={t(`hero.${disarmer(s)?.id ?? s.active}.name`)} onHide={() => setCoach((c) => ({ ...c, hidden: true }))} />}

      {/* (never beside a question or while a target is picked) */}
      {spot && !busy && panels.clear && !mode && !asking && !s.offer && !panels.grower && <GoalPointer spot={spot} world={world} />}

      {quest.peaceful && panels.clear && !asking && <FolkNames state={s} world={world} onPick={(x, y) => onPick({ tile: y * boardOfState(s).w + x, figure: null, door: null }, 'click')} />}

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
      {eventCard && <EventCard card={eventCard} open={openAir(quest.biome)} />}
      {/* (a finger's tip stays open: a question takes its place, for both do not fit on a phone) */}
      {groundTip && !busy && !(groundTip.touch && question) && (
        <GroundTip
          state={s}
          tip={groundTip}
          plans={plans}
          spell={mode?.kind === 'spell' ? mode.spell : undefined}
          onStrike={(a) => void dispatch(a)}
          onDismiss={() => setGroundTip(null)}
          onScreen={(x, y) => world.current?.tileOnScreen(x, y) ?? null}
        />
      )}

      {intro && (
        <QuestIntro
          questId={quest.id}
          state={s}
          onBegin={() => {
            panels.setIntro(false);
            feedback.speak('start', ...takeStart(s.heroes.map((x) => x.id)));
            audio.play('select');
          }}
        />
      )}
      <GamePanels s={s} h={h} busy={busy} table={table} panels={panels} orders={orders} world={world} onHelp={props.onHelp} onSettings={props.onSettings} onExit={props.onExit} leave={remote && t('lan.toTable')} remote={remote} />
    </div>
  );
}

/** The browser cannot draw the board. */
function NoTable({ onBack }: { onBack(): void }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <div className="forge-ui f-panel max-w-md p-6">
        <p className="mb-4">{t('misc.noWebgl')}</p>
        <button className="f-btn f-btn-ember" autoFocus onClick={onBack}>
          {t('menu.back')}
        </button>
      </div>
    </div>
  );
}
