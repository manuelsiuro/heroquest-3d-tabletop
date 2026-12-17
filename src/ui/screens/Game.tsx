import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENTS, type EventCardId } from '../../content/events';
import { COLLAPSE } from '../../content/collapse';
import { BELT_NUMBERS } from '../../content/items';
import { questById } from '../../content/quests';
import { inside } from '../../engine/board';
import { lineOfSight } from '../../engine/los';
import { Campaign, finishQuest } from '../../engine/campaign';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  barrelBlast,
  beltTargets,
  boardOfState,
  canAct,
  canUse,
  disarmable,
  dreadLevel,
  flaskVictims,
  heroById,
  heroSpells,
  holyWaterTargets,
  interactables,
  monsterVisible,
  pieceById,
  pieceTargets,
  reachable,
  spellTargets,
  terrainOf,
  visibleOf,
} from '../../engine/queries';
import { step } from '../../engine/reducer';
import { createGame } from '../../engine/state';
import { Action, BeltItem, GameEvent, GameState, HERO_ORDER, HeroClass, PieceState, SpellId, StepResult } from '../../engine/types';
import { devStep } from '../../engine/devOps';
import { devBridge } from '../../dev/bridge';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { clearQuest, QuestSave, saveQuest } from '../../game/storage';
import { t, useLang } from '../../i18n';
import { animate, DiceRequest } from '../../render/animator';
import { DiceTray } from '../../render/dice3d';
import { renderPortraits } from '../../render/portraits';
import { CameraView, PickResult, World } from '../../render/scene/world';
import { lootGoldOf, linesFor, LogLine, newNarration } from '../chronicle';
import { beltError, eliteRule, foeBehaviour, pieceRule } from '../contentText';
import { cap, monsterName, ref, tr } from '../text';
import { ActionBar, interactKind, Menu, Mode } from '../hud/ActionBar';
import { HeroCards } from '../hud/HeroCards';
import { Chronicle } from '../hud/Chronicle';
import { TopBar } from '../hud/TopBar';
import { Coach, coachTip, CoachState } from '../hud/Coach';
import { Banner, BannerState } from '../hud/Banner';
import { QuestIntro } from '../hud/QuestIntro';
import { GameMenu } from '../hud/GameMenu';
import { Inventory, type InventoryUse } from '../hud/Inventory';
import { EventCard, type EventCardState } from '../hud/EventCard';
import { TrinketOffer } from '../hud/TrinketOffer';

export interface QuestEnd {
  state: GameState;
  won: boolean;
  /** `loot`: gold the fallen foes dropped and the heroes gathered. */
  stats: { rounds: number; gold: number; slain: number; fallen: number; loot: number };
}

const VIEWS: CameraView[] = ['table', 'iso', 'top', 'hero'];

export function Game(props: {
  questId: string;
  campaign: Campaign;
  resume: QuestSave | null;
  onExit(): void;
  onEnd(end: QuestEnd, next: Campaign): void;
  onHelp(): void;
  onSettings(): void;
}) {
  useLang();
  const settings = useSettings();
  const quest = questById(props.questId);
  const [s, setS] = useState<GameState>(
    () =>
      props.resume?.state ??
      createGame(quest, props.campaign.party, (import.meta.env.DEV ? devBridge.takeSeed() : null) ?? (Date.now() & 0x7fffffff) ^ 0x5bd1e995)
  );
  const sRef = useRef(s);
  // the campaign is only updated when a quest ends, so its purse is the quest's starting gold
  const startGold = useRef(props.resume?.startGold ?? props.campaign.party.reduce((a, h) => a + h.gold, 0));
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [mode, setMode] = useState<Mode>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [log, setLog] = useState<LogLine[]>(() =>
    (props.resume?.log as LogLine[] | undefined) ?? [
      { id: 0, round: 1, tone: 'info', text: ref('log.start', { quest: ref(`quest.${quest.id}.title`), goal: ref(`quest.${quest.id}.goal`) }) },
    ]
  );
  const [banner, setBanner] = useState<BannerState | null>(null);
  /** A dungeon event card drawn or a room's surprise, shown a few seconds while the step plays on. */
  const [eventCard, setEventCard] = useState<EventCardState | null>(null);
  /** The Ash Tide as a playing step has moved it so far (null: as the state has it). */
  const [liveDread, setLiveDread] = useState<number | null>(null);
  /** Desktop: the ground under the mouse when it has a rule (terrain, a rumbling vent), and where to show it. */
  const [groundTip, setGroundTip] = useState<{ tile: number; x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [intro, setIntro] = useState(!props.resume);
  const [menu, setMenu] = useState(false);
  /** The hero whose inventory is open (any hero can be looked at; only the active one uses items). */
  const [inventory, setInventory] = useState<HeroClass | null>(null);
  const [diceCaption, setDiceCaption] = useState<string | null>(null);
  const [view, setView] = useState(0);
  const [failed, setFailed] = useState(false);
  const [chronicleOpen, setChronicleOpen] = useState(() => window.innerWidth >= 1280);
  const [coach, setCoach] = useState<CoachState>({ done: [], hidden: !settings.coach });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trayRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const tray = useRef<DiceTray | null>(null);
  const pickRef = useRef<(p: PickResult, kind: 'hover' | 'click') => void>(() => {});
  // opens and closes the action bar's lists (spellbook, belt) from the keyboard
  const setMenuRef = useRef<(f: (v: Menu) => Menu) => void>(() => {});
  const bindMenus = useCallback((f: (fn: (v: Menu) => Menu) => void) => {
    setMenuRef.current = f;
  }, []);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ---------------------------------------------------------------- world lifecycle
  useEffect(() => {
    const canvas = canvasRef.current!;
    let w: World | undefined;
    try {
      w = new World(canvas, {
        quality: settings.quality,
        reducedMotion: settings.reducedMotion,
        shake: settings.shake,
        onPick: (p, k) => pickRef.current(p, k),
      });
      w.load(sRef.current, visibleOf(sRef.current));
    } catch (e) {
      console.error(e);
      w?.dispose();
      setFailed(true);
      return;
    }
    world.current = w;
    if (import.meta.env.DEV)
      Object.assign(window, {
        __world: w,
        __state: () => sRef.current,
        __win: () => finishRef.current({ ...structuredClone(sRef.current), phase: 'won' }),
      });
    let trayObs: ResizeObserver | null = null;
    if (trayRef.current) {
      tray.current = new DiceTray(trayRef.current);
      trayObs = new ResizeObserver(() => tray.current?.resize());
      trayObs.observe(trayRef.current);
    }
    renderPortraits();
    audio.startMusic(quest.biome);
    audio.setDread(dreadLevel(sRef.current));
    if (sRef.current.collapse) audio.setCollapse(true);
    return () => {
      trayObs?.disconnect();
      tray.current?.dispose();
      tray.current = null;
      w.dispose();
      world.current = null;
    };
    // created once per quest
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    world.current?.setOptions({ reducedMotion: settings.reducedMotion, shake: settings.shake });
  }, [settings.reducedMotion, settings.shake]);
  useEffect(() => {
    world.current?.setQuality(settings.quality);
  }, [settings.quality]);

  // ---------------------------------------------------------------- derived
  const h = s.phase === 'heroes' ? activeHero(s) : null;
  const reach = useMemo(() => (h && h.alive && h.turn.rolled != null && h.turn.moveLeft > 0 ? reachable(s, h.id) : null), [s, h]);
  const targets = useMemo((): string[] => {
    if (!h || !mode) return [];
    // foes, and the powder barrels the hero could strike or shoot
    if (mode.kind === 'attack') return [...attackTargets(s, h).map((m) => m.id), ...pieceTargets(s, h)];
    if (mode.kind === 'spell') return spellTargets(s, h, mode.spell);
    if (mode.kind === 'holy') return holyWaterTargets(s, h);
    if (mode.kind === 'belt') return beltTargets(s, h, mode.item);
    return [];
  }, [s, h, mode]);

  // highlights on the board
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    if (busy || !h) {
      w.setHighlights({});
      w.setTargets([]);
      return;
    }
    const b = boardOfState(s);
    const tileOfTarget = (id: string): number | null => {
      if (/^\d+$/.test(id)) return Number(id);
      const m = s.monsters.find((mm) => mm.id === id);
      if (m) return m.y * b.w + m.x;
      const piece = s.pieces?.find((pp) => pp.id === id);
      if (piece) return piece.y * b.w + piece.x;
      const hh = s.heroes.find((x) => x.id === id);
      return hh ? hh.y * b.w + hh.x : null;
    };
    // barrels are not figures: they show as target tiles only
    const figure = (id: string) => !/^\d+$/.test(id) && !s.pieces?.some((pp) => pp.id === id);
    if (mode) {
      const tt = targets.map(tileOfTarget).filter((x): x is number => x != null);
      const tileTargets = (mode.kind === 'spell' || mode.kind === 'belt') && targets.every((x) => /^\d+$/.test(x));
      // a fire flask over a tile it can reach: the square it would burn, and the foes in it
      if (mode.kind === 'belt' && mode.item === 'fire_flask' && hover != null && targets.includes(String(hover))) {
        const x = hover % b.w;
        const y = Math.floor(hover / b.w);
        const burnt = flaskVictims(s, x, y);
        w.setHighlights({ tiles: tt, path: flaskArea(s, x, y), targets: burnt.map((m) => m.y * b.w + m.x), hover });
        w.setTargets(burnt.map((m) => `monster:${m.id}`));
        return;
      }
      w.setHighlights(tileTargets ? { tiles: tt, hover } : { targets: tt, hover });
      w.setTargets(targets.filter(figure).map((x) => (HERO_ORDER.includes(x as HeroClass) ? `hero:${x}` : `monster:${x}`)));
      return;
    }
    w.setTargets(canAct(s, h) ? attackTargets(s, h).map((m) => `monster:${m.id}`) : []);
    const path = hover != null && reach?.get(hover);
    const barrels = pieceTargets(s, h).map(tileOfTarget).filter((x): x is number => x != null);
    w.setHighlights({
      reach: reach ? reach.keys() : [],
      path: path ? path : undefined,
      targets: barrels.length ? barrels : undefined,
      hover,
      selected: h.y * b.w + h.x,
    });
  }, [s, h, reach, mode, targets, hover, busy]);

  // ---------------------------------------------------------------- feedback
  const showToast = useCallback((text: string) => {
    setToast({ text, id: Date.now() });
  }, []);
  useEffect(() => {
    if (!diceCaption || busy) return;
    const id = setTimeout(() => setDiceCaption(null), 3500);
    return () => clearTimeout(id);
  }, [diceCaption, busy]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!eventCard) return;
    const id = setTimeout(() => setEventCard(null), settingsRef.current.fast ? 2600 : 3800);
    return () => clearTimeout(id);
  }, [eventCard]);

  const hooks = useMemo(
    () => ({
      sound: (n: string) => audio.play(n),
      dice: async (req: DiceRequest, hl?: { hits: number[]; blocks: number[]; damage?: number; crit?: boolean }) => {
        const st = settingsRef.current;
        const d6 = req.find((r) => r.kind === 'd6');
        setDiceCaption(null);
        await tray.current?.roll(req, { fast: st.fast, reducedMotion: st.reducedMotion, shapes: st.shapes });
        if (d6 && d6.kind === 'd6') setDiceCaption(`${t('dice.move')} · ${d6.value}`);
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
          const dur = st.fast ? 900 : 1400;
          setBanner({ text, tone, id: Date.now() });
          setTimeout(() => {
            setBanner(null);
            done();
          }, dur);
        }),
    }),
    []
  );

  // ---------------------------------------------------------------- dispatch
  // gold gathered from the fallen, for the results (a resumed quest counts its saved chronicle)
  const lootGold = useRef(props.resume ? lootGoldOf(log) : 0);
  const finish = useCallback(
    (end: GameState) => {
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
      };
      clearQuest();
      props.onEnd(result, finishQuest(props.campaign, end, quest.reward));
    },
    [props, quest.reward]
  );

  const finishRef = useRef(finish);
  finishRef.current = finish;

  /** Plays a step's events on the board, then makes its state current and saves it. */
  const play = useCallback(
    async (prev: GameState, res: StepResult) => {
      const w = world.current;
      busyRef.current = true;
      setBusy(true);
      setMode(null);
      const st = settingsRef.current;
      let round = prev.round;
      // the chronicle's memory of this step (an event card and the lines it leads to)
      const nar = newNarration();
      const onEvent = (e: GameEvent) => {
        if (e.t === 'phase' && e.phase === 'heroes') round = e.round;
        // a turn is over (the next hero is up, or the enemies' or heroes' phase begins):
        // the dice of the last roll leave the tray
        if (e.t === 'select' || e.t === 'phase') {
          tray.current?.fadeOut(st.reducedMotion ? 0 : 450);
          setDiceCaption(null);
        }
        if (e.t === 'gather') lootGold.current += e.gold;
        if (e.t === 'dread') setLiveDread(e.value);
        // an event card (a quiet one only makes a chronicle line) and a room's surprise
        if (e.t === 'dungeon' && e.card !== 'quiet') setEventCard({ id: Date.now(), kind: 'event', card: e.card as EventCardId });
        if (e.t === 'room') setEventCard({ id: Date.now(), kind: 'room', room: e.kind, hero: e.hero });
        // the warden fell: the place comes down (the top bar keeps a strip until everyone is out)
        if (e.t === 'collapse') void hooks.banner(t('hud.collapse'), 'danger');
        const lines = linesFor([e], res.state, round, nar);
        if (lines.length) setLog((l) => [...l.slice(-199), ...lines]);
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
      busyRef.current = false;
      setBusy(false);
      // music follows danger
      const vis = visibleOf(res.state);
      const b = boardOfState(res.state);
      audio.setIntensity(res.state.monsters.some((m) => m.alive && m.aware && vis[m.y * b.w + m.x]) ? 1 : 0);
      // the tide's drone follows the Ash Tide's level
      audio.setDread(dreadLevel(res.state));
      if (res.state.phase === 'won' || res.state.phase === 'lost') {
        setTimeout(() => finish(res.state), 900);
      } else {
        setLog((l) => {
          saveQuest({ state: res.state, log: l, savedAt: Date.now(), startGold: startGold.current });
          return l;
        });
      }
    },
    [hooks, finish]
  );

  const dispatch = useCallback(
    async (a: Action) => {
      if (busyRef.current) return;
      const prev = sRef.current;
      const res = step(prev, a);
      if (res.error) {
        showToast(t(res.error));
        audio.play('error');
        return;
      }
      await play(prev, res);
    },
    [play, showToast]
  );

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
    };
    devBridge.changed();
    return () => {
      devBridge.game = null;
      devBridge.pick = null;
      devBridge.changed();
    };
  }, []);
  useEffect(() => {
    if (import.meta.env.DEV) devBridge.changed();
  }, [s, busy]);

  // ---------------------------------------------------------------- picking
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
    const label = piece.type === 'barrel' ? t('act.attack') : t(`act.${interactKind(sRef.current, piece.id)}`);
    showToast(t('hud.confirmTap', { act: label }));
  };

  pickRef.current = (p, kind) => {
    const cur = sRef.current;
    const b = boardOfState(cur);
    if (kind === 'hover') {
      setHover(p.tile);
      // ground with a rule of its own, on a tile the party has seen: its name and rule by the pointer
      const tile = p.tile;
      const ruled = tile != null && cur.explored[tile] === 1 && (terrainOf(cur, tile) != null || cur.vents?.includes(tile) || cur.cracks?.includes(tile) || cur.masonry?.includes(tile) || tipFoe(cur, tile) != null || tipPiece(cur, tile) != null);
      setGroundTip((g) => (!ruled ? null : g && g.tile === tile ? g : { tile: tile!, ...pointer.current }));
      return;
    }
    if (import.meta.env.DEV && devBridge.pick?.(p)) return;
    if (busyRef.current || cur.phase !== 'heroes' || intro || menu) return;
    const hh = activeHero(cur);
    const tileId = p.tile;
    // target modes
    if (mode) {
      let target: string | null = null;
      if (p.figure?.startsWith('monster:')) target = p.figure.slice(8);
      else if (p.figure?.startsWith('hero:')) target = p.figure.slice(5);
      // a powder barrel is struck by tapping its tile
      if (mode.kind === 'attack' && !target && tileId != null) target = barrelAt(cur, tileId)?.id ?? null;
      if ((mode.kind === 'spell' || mode.kind === 'belt') && targets.every((x) => /^\d+$/.test(x)) && tileId != null) target = String(tileId);
      if (target && targets.includes(target)) {
        if (mode.kind === 'attack') void dispatch({ a: 'attack', target });
        else if (mode.kind === 'holy') void dispatch({ a: 'holyWater', target });
        else if (mode.kind === 'belt') {
          if (/^\d+$/.test(target)) void dispatch({ a: 'use', item: mode.item, x: Number(target) % b.w, y: Math.floor(Number(target) / b.w) });
          else void dispatch({ a: 'use', item: mode.item, target });
        }
        else if (/^\d+$/.test(target)) void dispatch({ a: 'cast', spell: mode.spell, x: Number(target) % b.w, y: Math.floor(Number(target) / b.w) });
        else void dispatch({ a: 'cast', spell: mode.spell, target });
      } else {
        setMode(null);
      }
      return;
    }
    if (p.figure?.startsWith('hero:')) {
      const id = p.figure.slice(5) as HeroClass;
      if (id !== cur.active) {
        void dispatch({ a: 'select', hero: id });
        return;
      }
    }
    if (p.figure?.startsWith('monster:')) {
      const id = p.figure.slice(8);
      if (canAct(cur, hh) && attackTargets(cur, hh).some((m) => m.id === id)) {
        void dispatch({ a: 'attack', target: id });
        return;
      }
    }
    if (tileId != null && !p.figure) {
      const barrel = barrelAt(cur, tileId);
      if (barrel && pieceTargets(cur, hh).includes(barrel.id)) {
        if (barrelBlast(cur, barrel.id).heroes.length) confirmTap(barrel, { a: 'attack', target: barrel.id });
        else void dispatch({ a: 'attack', target: barrel.id });
        return;
      }
    }
    if (p.door) {
      // a portcullis answers only to its lever
      const door = cur.doors.find((d) => d.id === p.door);
      if (door?.portcullis && !door.open) {
        showToast(t('err.gate'));
        audio.play('error');
        return;
      }
      if (adjacentDoors(cur, hh).includes(p.door)) {
        void dispatch({ a: 'door', id: p.door });
        return;
      }
    }
    if (tileId != null) {
      const x = tileId % b.w;
      const y = Math.floor(tileId / b.w);
      // chests, altars and shrines, braziers (any tile of their footprint), the prisoner
      const inter = interactables(cur, hh);
      const chest = cur.chests.find((c) => c.x === x && c.y === y && inter.includes(c.id));
      const prop = cur.props.find((pp) => pp.x === x && pp.y === y && inter.includes(pp.id));
      const fi = b.furnitureAt[tileId];
      const brazier = fi >= 0 && inter.includes(`f${fi}`) ? `f${fi}` : null;
      const comp = cur.companion && cur.companion.x === x && cur.companion.y === y && inter.includes('companion');
      // a lever or a statue fills its tile: tapping it pulls or shoves
      const solid = cur.pieces?.find((pp) => (pp.type === 'lever' || pp.type === 'statue') && pp.x === x && pp.y === y && inter.includes(pp.id));
      if (chest || prop || brazier || comp || solid) {
        void dispatch({ a: 'interact', id: chest?.id ?? prop?.id ?? brazier ?? solid?.id ?? 'companion' });
        return;
      }
      const r = reachable(cur, hh.id);
      if (r.has(tileId) && !(x === hh.x && y === hh.y)) {
        void dispatch({ a: 'move', x, y });
        return;
      }
      // a chandelier overhead or a bridge underfoot, when the tap is not a walk there
      const overhead = cur.pieces?.find(
        (pp) => inter.includes(pp.id) && ((pp.type === 'chandelier' && pp.x === x && pp.y === y) || (pp.type === 'bridge' && pp.tiles?.includes(tileId)))
      );
      if (overhead && !(x === hh.x && y === hh.y)) {
        confirmTap(overhead, { a: 'interact', id: overhead.id });
        return;
      }
      if (hh.turn.rolled == null && !(x === hh.x && y === hh.y)) showToast(t('err.rollFirst'));
    }
  };

  // ---------------------------------------------------------------- actions
  const act = useCallback(
    (name: string) => {
      const cur = sRef.current;
      if (busyRef.current || cur.phase !== 'heroes') return;
      const hh = activeHero(cur);
      audio.play('click');
      switch (name) {
        case 'roll':
          void dispatch({ a: 'roll' });
          break;
        case 'attack': {
          // a lone foe is struck at once; a barrel is always picked on the board (its blast is wide)
          const tg = [...attackTargets(cur, hh).map((m) => m.id), ...pieceTargets(cur, hh)];
          if (tg.length === 1 && !pieceById(cur, tg[0])) void dispatch({ a: 'attack', target: tg[0] });
          else setMode((m) => (m?.kind === 'attack' ? null : { kind: 'attack' }));
          break;
        }
        case 'treasure':
          void dispatch({ a: 'searchTreasure' });
          break;
        case 'traps':
          void dispatch({ a: 'searchTraps' });
          break;
        case 'disarm': {
          const d = disarmable(cur, hh);
          if (d.length) void dispatch({ a: 'disarm', trap: d[0] });
          break;
        }
        case 'use': {
          const i = interactables(cur, hh);
          if (i.length) void dispatch({ a: 'interact', id: i[0] });
          else {
            const d = disarmable(cur, hh);
            if (d.length) void dispatch({ a: 'disarm', trap: d[0] });
          }
          break;
        }
        case 'door': {
          const d = adjacentDoors(cur, hh);
          if (d.length) void dispatch({ a: 'door', id: d[0] });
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
        case 'end':
          void dispatch({ a: 'end' });
          break;
      }
    },
    [dispatch]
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

  /** A belt item: the smoke bomb and lantern oil act at once, the others ask for a target (a lone foe is taken at once). */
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
      if (item === 'smoke_bomb' || item === 'lantern_oil') {
        void dispatch({ a: 'use', item });
        return;
      }
      if (item === 'ember_scroll') {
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

  const selectHero = useCallback(
    (id: HeroClass) => {
      if (busyRef.current) return;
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
    [dispatch]
  );

  const nextView = useCallback(() => {
    setView((v) => {
      const n = (v + 1) % VIEWS.length;
      world.current?.setView(VIEWS[n]);
      return n;
    });
  }, []);

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat && !e.code.startsWith('Arrow')) return;
      if (intro || menu || document.querySelector('[role="dialog"]')) return;
      const tgt = e.target as HTMLElement;
      if (tgt.tagName === 'INPUT' || tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA') return;
      // Space and Enter belong to a focused button, not to "end turn"
      if ((e.code === 'Space' || e.code === 'Enter') && tgt instanceof Element && tgt.matches(':focus-visible') && tgt.closest('button,a,[role="switch"],[role="radio"],[role="menuitem"]')) return;
      const w = world.current;
      const map: Record<string, () => void> = {
        KeyR: () => act('roll'),
        KeyF: () => act('attack'),
        KeyT: () => act('treasure'),
        KeyP: () => act('traps'),
        KeyE: () => act('use'),
        KeyO: () => act('door'),
        KeyD: () => act('drink'),
        KeyI: () => setInventory(sRef.current.active),
        Space: () => act('end'),
        KeyC: () => {
          if (busyRef.current) return;
          setMode(null);
          setMenuRef.current((v) => (v === 'spells' ? null : 'spells'));
        },
        KeyB: () => {
          if (busyRef.current) return;
          setMode(null);
          setMenuRef.current((v) => (v === 'belt' ? null : 'belt'));
        },
        KeyV: () => nextView(),
        Escape: () => {
          if (document.querySelector('[role="menu"]')) setMenuRef.current(() => null);
          else if (mode) setMode(null);
          else setMenu(true);
        },
        ArrowLeft: () => w?.pan(-1, 0),
        ArrowRight: () => w?.pan(1, 0),
        ArrowUp: () => w?.pan(0, 1),
        ArrowDown: () => w?.pan(0, -1),
        Comma: () => w?.rotate(Math.PI / 8),
        Period: () => w?.rotate(-Math.PI / 8),
        Equal: () => w?.zoom(0.85),
        Minus: () => w?.zoom(1.18),
        NumpadAdd: () => w?.zoom(0.85),
        NumpadSubtract: () => w?.zoom(1.18),
      };
      const digit = /^Digit([1-4])$/.exec(e.code);
      if (digit) {
        e.preventDefault();
        selectHero(HERO_ORDER[Number(digit[1]) - 1]);
        return;
      }
      const f = map[e.code];
      if (f && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        f();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, selectHero, nextView, mode, intro, menu]);

  // ---------------------------------------------------------------- coach
  const tip = quest.tutorial && !coach.hidden && settings.coach && !intro ? coachTip(s, coach) : null;

  if (failed) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="forge-ui f-panel max-w-md p-6">
          <p className="mb-4">{t('misc.noWebgl')}</p>
          <button className="f-btn" onClick={props.onExit}>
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
      onPointerMoveCapture={(e) => {
        // before the board's own listener, so a hover knows where the pointer is
        if (e.pointerType !== 'mouse') return;
        const r = rootRef.current!.getBoundingClientRect();
        pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      }}
    >
      <div className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label={t(`quest.${quest.id}.title`)} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />

      <TopBar
        state={s}
        dread={liveDread ?? s.dread ?? 0}
        onTide={() => setCoach((c) => (c.done.includes('tide') ? c : { ...c, done: [...c.done, 'tide'] }))}
        onMenu={() => setMenu(true)}
        onInventory={() => setInventory(sRef.current.active)}
        onChronicle={() => setChronicleOpen((v) => !v)}
        chronicleOpen={chronicleOpen}
        onView={nextView}
        view={VIEWS[view]}
      />

      <HeroCards state={s} busy={busy} onSelect={selectHero} />

      {chronicleOpen && <Chronicle lines={log} onClose={() => setChronicleOpen(false)} />}

      <div
        className="pointer-events-none absolute right-2 flex flex-col items-end gap-1 sm:right-4"
        style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px))' }}
      >
        <canvas ref={trayRef} className="h-[104px] w-[220px] sm:h-[120px] sm:w-[260px]" aria-hidden="true" />
        {diceCaption && (
          <p className="forge-ui f-plate f-num px-4 py-1.5 text-[0.8rem] tracking-[0.06em] text-[#ffd9a0]" role="status">
            {diceCaption}
          </p>
        )}
      </div>

      <ActionBar
        state={s}
        busy={busy}
        mode={mode}
        onAct={act}
        onCast={cast}
        onBelt={applyBelt}
        onCancel={() => setMode(null)}
        bindMenus={bindMenus}
      />

      {tip && <Coach tip={tip} onHide={() => setCoach((c) => ({ ...c, hidden: true }))} />}

      {toast && (
        <div
          key={toast.id}
          className="forge-ui f-plate anim-rise pointer-events-none absolute left-1/2 w-max max-w-[min(32rem,calc(100vw-24px))] -translate-x-1/2 px-5 py-2.5 text-center text-[0.95rem] text-balance text-[#eadbbf]"
          style={{ bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + 12px)' }}
          role="alert"
        >
          {toast.text}
        </div>
      )}

      {banner && <Banner banner={banner} />}
      {eventCard && <EventCard card={eventCard} />}
      {groundTip && !busy && <GroundTip state={s} tip={groundTip} />}

      {intro && (
        <QuestIntro
          questId={quest.id}
          onBegin={() => {
            setIntro(false);
            audio.play('select');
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
        />
      )}

      {/* a trinket offer waits for the step's animation, and for the menu and the inventory to close */}
      {s.offer && s.phase === 'heroes' && !busy && !intro && !menu && !inventory && (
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

/** A powder barrel still standing on tile `i`. */
function barrelAt(s: GameState, i: number): PieceState | undefined {
  const w = boardOfState(s).w;
  return s.pieces?.find((p) => p.type === 'barrel' && !p.gone && p.y * w + p.x === i);
}

/** A monster the party sees on tile `i`. */
function tipFoe(s: GameState, i: number) {
  const w = boardOfState(s).w;
  const m = s.monsters.find((mm) => mm.alive && mm.y * w + mm.x === i);
  return m && monsterVisible(s, visibleOf(s), m) ? m : null;
}

/** A thing to use on tile `i` (a bridge on any of its tiles). */
function tipPiece(s: GameState, i: number): PieceState | null {
  const w = boardOfState(s).w;
  return s.pieces?.find((p) => !p.gone && (p.y * w + p.x === i || p.tiles?.includes(i))) ?? null;
}

/**
 * Desktop hover: the name and rule of what is under the mouse: a foe (an elite's trait, a
 * monster's own ways), a thing to use, the ground (terrain, a vent about to erupt, a crack about
 * to give way in a collapse, stones about to fall).
 */
function GroundTip({ state: s, tip }: { state: GameState; tip: { tile: number; x: number; y: number } }) {
  const terrain = terrainOf(s, tip.tile);
  const vent = s.vents?.includes(tip.tile);
  const cracked = s.cracks?.includes(tip.tile);
  const masonry = s.masonry?.includes(tip.tile);
  const foe = tipFoe(s, tip.tile);
  const piece = tipPiece(s, tip.tile);
  if (!terrain && !vent && !cracked && !masonry && !foe && !piece) return null;
  const ways = foe && !foe.boss ? foeBehaviour(foe.type) : null;
  const W = 256;
  const left = Math.max(8, Math.min(tip.x + 18, window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(tip.y + 20, window.innerHeight - (foe || piece ? 220 : 140)));
  return (
    <div
      className="forge-ui f-plate anim-fade pointer-events-none absolute z-20 px-3.5 py-2 text-[0.84rem] leading-snug text-[#e6d6b8]"
      style={{ left, top, width: W }}
      role="tooltip"
    >
      {foe && (
        <span className="mb-1 block">
          <span className="flex items-baseline gap-2">
            <span className="f-title min-w-0 flex-1 text-[0.82rem]">{cap(tr(monsterName(foe)))}</span>
            <span className="f-num shrink-0 text-[0.78rem] text-[#e8c27a]">{t('stat.bodyShort', { n: Math.max(0, foe.body), max: foe.maxBody })}</span>
          </span>
          {foe.elite && (
            <span className="mt-0.5 block">
              <span className="mr-1.5 inline-block rounded-sm bg-[#5a1e0c] px-1.5 py-px font-display text-[0.66rem] font-bold tracking-[0.08em] text-[#ffd29a] uppercase shadow-[0_0_0_1px_#a0522d]">
                {t('elite.name')} · {t(`elite.${foe.elite}`)}
              </span>
              {eliteRule(foe.elite)}
            </span>
          )}
          {ways && <span className="mt-0.5 block text-[#cdbb98] italic">{ways}</span>}
        </span>
      )}
      {piece && !foe && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem]">{t(`piece.${piece.type}`)}</span>
          <span className="block">{pieceRule(piece.type)}</span>
          {piece.type === 'lever' && <span className="block text-[#cdbb98] italic">{t(piece.on ? 'hud.lever.on' : 'hud.lever.off')}</span>}
        </span>
      )}
      {vent && (
        <>
          <span className="f-title block text-[0.82rem] text-[#ff9a6a]">{t('hud.vent')}</span>
          <span className="block">{t('hud.vent.desc', { n: EVENTS.ventDamage })}</span>
        </>
      )}
      {cracked && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem] text-[#ff7a5a]">{t('tip.cracked')}</span>
          <span className="block">{t('tip.cracked.desc', { n: COLLAPSE.tumbleDamage })}</span>
        </span>
      )}
      {masonry && (
        <span className="mb-1 block">
          <span className="f-title block text-[0.82rem] text-[#ff9a6a]">{t('tip.masonry')}</span>
          <span className="block">{t('tip.masonry.desc', { n: EVENTS.masonryDamage })}</span>
        </span>
      )}
      {terrain && piece?.type !== 'bridge' && (
        <>
          <span className={`f-title block text-[0.82rem] ${vent ? 'mt-1' : ''}`}>{t(`terrain.${terrain}`)}</span>
          <span className="block">{t(`terrain.${terrain}.desc`)}</span>
        </>
      )}
    </div>
  );
}

/** The tiles a fire flask landing on (x, y) would burn: its square, not through walls. */
function flaskArea(s: GameState, x: number, y: number): number[] {
  const b = boardOfState(s);
  const r = BELT_NUMBERS.flaskRadius;
  const out: number[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (inside(b, nx, ny) && b.region[ny * b.w + nx] >= 0 && lineOfSight(b, s.doors, x, y, nx, ny)) out.push(ny * b.w + nx);
    }
  return out;
}

function advanceCoach(c: CoachState, e: GameEvent): CoachState {
  const mark = (k: string) => (c.done.includes(k) ? c : { ...c, done: [...c.done, k] });
  switch (e.t) {
    case 'roll':
      return mark('roll');
    case 'door':
      return mark('move');
    case 'attack':
      return e.from.kind === 'hero' ? mark('attack') : c;
    case 'phase':
      return e.phase === 'enemies' ? mark('end') : c;
    case 'card':
    case 'empty':
      return mark('treasure');
    case 'found':
      return mark('traps');
    default:
      return c;
  }
}
