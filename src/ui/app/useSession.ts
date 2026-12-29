// Where the player is and with what: the screen up, the slot's campaign, and every way from one quest
// or screen to another that also writes progress.
import { useCallback, useEffect, useRef, useState } from 'react';
import { delveId, isDelve, parseDelveId } from '../../content/delve/spec';
import { questById } from '../../content/quests';
import type { PlaceId } from '../../content/world/places';
import type { RegionId } from '../../content/world/region';
import { devBridge } from '../../dev/bridge';
import type { OrderId } from '../../content/orders';
import { questBonds } from '../../engine/bonds';
import { campStep, type CampDo } from '../../engine/camp/step';
import { newCampaign, type Campaign } from '../../engine/campaign';
import { dailyOf } from '../../engine/daily';
import { setOutOn, worldOf } from '../../engine/journey';
import { noted } from '../../engine/logbook';
import { huntOf } from '../../engine/orders';
import { createGame } from '../../engine/state';
import type { DelveMutator, GameState } from '../../engine/types';
import type { Written } from '../../game/book';
import { clearQuest, dailyStore, deleteSaveSlot, loadCampaign, loadDaily, loadQuest, saveCampaign, takeTheirs, type QuestSave } from '../../game/saves';
import { getActiveSlot, setActiveSlot } from '../../game/storage';
import { keepOurs } from '../../game/tabs';
import { useOtherTab } from '../components/hooks';
import type { QuestEnd } from '../screens/game/useQuestPlay';
import type { ScenarioView } from '../screens/ScenarioPlay';
import { questSeed } from './questSeed';

/** Where a new campaign is played, and the slot that holds it. */
export interface NewCampaign {
  region: RegionId;
  slot: number;
}

export type Screen =
  | { id: 'title' }
  /** A new campaign: its land and the slot it is kept in (as they were chosen, coming back), then its company. */
  | { id: 'lands'; chosen?: NewCampaign }
  | { id: 'party'; for: NewCampaign }
  /** Its first pages. */
  | { id: 'opening' }
  | { id: 'camp' }
  /** `back`: where the traders stand, if not at the camp: a village on the map. */
  | { id: 'market'; back?: 'vale' | 'again'; order?: OrderId }
  | { id: 'delve' }
  /** `to`: the place to look at first. */
  | { id: 'vale'; to?: PlaceId }
  /** The scenarios, played from here to their end; `view`: what of them is up. */
  | { id: 'custom'; view: ScenarioView }
  | { id: 'descend'; questId: string; mutators?: DelveMutator[] }
  /** The king has fallen: the last choice, or what it led to. */
  | { id: 'ending'; /** One of the stories before this one, by its place. */ story?: number }
  /** Setting out again, harder. */
  | { id: 'again' }
  /** `back`: where it was opened from, if not from the title. */
  | { id: 'journal'; back?: 'camp' | 'vale' }
  | { id: 'daily' }
  | { id: 'game'; start: GameState; resume: QuestSave | null; key: number; day?: string; /** It is over and recorded, its last action still playing: the company as it set out. */ over?: { before: Campaign; written?: Written } }
  | { id: 'results'; end: QuestEnd; before: Campaign; day?: string; written?: Written };

export type Session = ReturnType<typeof useSession>;

export function useSession() {
  const [screen, setScreen] = useState<Screen>({ id: 'title' });
  const [slot, setSlot] = useState(() => getActiveSlot());
  const [campaign, showCampaign] = useState<Campaign | null>(() => loadCampaign());
  /** The campaign as it is, before the screen is drawn again: several actions may come at once. */
  const live = useRef(campaign);
  const setCampaign = useCallback((c: Campaign | null) => {
    live.current = c;
    showCampaign(c);
  }, []);
  /** Another tab went on with the slot, or today's vault, of the quest on this one's table: the player chooses whose progress stays. */
  const [taken, setTaken] = useState(false);
  /** Counts the changes other tabs made to today's vault while its screen is up: it is read again. */
  const [dailyAt, setDailyAt] = useState(0);
  /** The levels' choices were put off: the war table's button opens them again. */
  const [levelsLater, setLevelsLater] = useState(false);

  /** The day of today's vault on the table or in the results. */
  const tableDay = screen.id === 'game' || screen.id === 'results' ? screen.day : undefined;

  // between quests everything is stored as it happens, so the other tab's progress is simply shown;
  // a quest on the table (or its results) would be lost
  useOtherTab((what) => {
    // (a scenario sees to its own)
    if (what === 'scenario') return;
    const onTable = screen.id === 'game' || screen.id === 'results' ? (tableDay ? 'daily' : 'slot') : null;
    if (onTable === what) setTaken(true);
    else if (what === 'slot') setCampaign(takeTheirs());
    else setDailyAt((n) => n + 1);
  });

  const updateCampaign = useCallback((changed: Campaign) => {
    const c = noted(changed);
    setCampaign(c);
    saveCampaign(c);
    return c;
  }, [setCampaign]);

  /** What the company does between two quests. */
  const act = useCallback<CampDo>((a) => {
    const was = live.current!;
    const r = campStep(was, a);
    return r.campaign === was ? r : { ...r, campaign: updateCampaign(r.campaign) };
  }, [updateCampaign]);

  /** A new game of a quest with the company (its creatures and loot are drawn here, before their models load). */
  const newGame = (questId: string, mutators?: DelveMutator[]) => {
    const c = campaign ?? newCampaign();
    const quest = questById(questId);
    const start = createGame(quest, c.party, questSeed(c, quest), { difficulty: c.difficulty, mutators, blessing: c.blessing, bonds: questBonds(c.bonds), hunt: huntOf(c, questId), ...(isDelve(questId) ? {} : { facts: worldOf(c).facts, cycle: c.cycle, oaths: c.oaths, lessons: c.lessons }), hour: worldOf(c).watch });
    setScreen({ id: 'game', start, resume: null, key: Date.now() });
  };

  /** `onMap`: set out from the vale's map, and back to it after. */
  const startQuest = (questId: string, mutators?: DelveMutator[], onMap = false) => {
    clearQuest();
    if (campaign) updateCampaign(setOutOn(campaign, questId, onMap));
    newGame(questId, mutators);
  };

  /** Back to the quest under way (the camp if there is none). */
  const resumeQuest = () => {
    const q = loadQuest();
    if (q) setScreen({ id: 'game', start: q.state, resume: q, key: Date.now() });
    else setScreen({ id: 'camp' });
  };

  /** Today's vault, from the start or where it was left. */
  const playDaily = (day: string, resume: QuestSave | null = null) => {
    const d = dailyOf(day);
    if (!resume) {
      // (a new start is the player's own choice: it goes over what another tab stored, which is then told)
      loadDaily(day);
      dailyStore(day).clear();
    }
    setScreen({ id: 'game', start: resume?.state ?? createGame(questById(d.questId), d.party, d.seed, { mutators: d.mutators }), resume, key: Date.now(), day });
  };

  /** A delve floor won with floors still below: the way down (the stair's short screen, then the next floor). */
  const descendFrom = (end: QuestEnd) => {
    const d = parseDelveId(end.state.questId);
    if (!end.won || !d || d.floor >= d.floors - 1) return undefined;
    return () => setScreen({ id: 'descend', questId: delveId({ ...d, floor: d.floor + 1 }), mutators: end.state.mutators });
  };

  const selectSlot = (n: number) => {
    const next = setActiveSlot(n);
    setSlot(next);
    setCampaign(loadCampaign(next));
    setLevelsLater(false);
  };
  /** A new company takes a slot, the one in use if none is said, and the pages its campaign opens on come up. */
  const begin = (c: Campaign, into = slot) => {
    if (into !== slot) selectSlot(into);
    clearQuest();
    updateCampaign(c);
    setScreen({ id: 'opening' });
  };
  const deleteSlot = (n: number) => {
    deleteSaveSlot(n);
    if (n === slot) setCampaign(null);
  };

  /** The two answers to `taken`. */
  const keepOurTable = () => {
    keepOurs(tableDay ? 'daily' : 'slot');
    setTaken(false);
  };
  const takeTheirTable = () => {
    setTaken(false);
    if (tableDay) {
      const theirs = loadDaily(tableDay);
      if (theirs) playDaily(tableDay, theirs);
      else setScreen({ id: 'daily' });
      return;
    }
    setCampaign(takeTheirs());
    resumeQuest();
  };

  // the developer drawer reaches the campaign and quest start through the bridge
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    devBridge.app = {
      screen: () => screen.id,
      campaign: () => campaign,
      setCampaign: updateCampaign,
      startQuest: (id, seed) => {
        devBridge.nextSeed = seed ?? null;
        startQuest(id);
      },
      newCampaign: (region) => begin(newCampaign(undefined, undefined, region)),
      go: (id, c) => {
        if (c) updateCampaign(c);
        setScreen({ id });
      },
    };
    devBridge.changed();
  });

  // the campaign screen without a campaign (none yet, or progress just reset): a new company first
  const campless = screen.id === 'camp' && !campaign;
  useEffect(() => {
    if (campless) setScreen({ id: 'lands' });
  }, [campless]);

  return {
    screen, setScreen, slot, campaign, setCampaign, act, dailyAt, levelsLater, setLevelsLater,
    startQuest, resumeQuest, playDaily, descendFrom, begin, selectSlot, deleteSlot, taken, keepOurTable, takeTheirTable,
  };
}
