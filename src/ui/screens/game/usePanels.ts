// The panels over the table (the menu, the map, an inventory, a trader's counter, a talk, a level's
// choice): which are open, and what may show beside them.
import { useCallback, useState } from 'react';
import type { FolkId } from '../../../content/world/folk';
import { pendingPicks } from '../../../engine/growth';
import { activeHero, boardOfState } from '../../../engine/queries';
import { folkNear } from '../../../engine/talk';
import { tradersNear } from '../../../engine/trade';
import type { GameState, HeroClass, HeroState } from '../../../engine/types';
import type { Met } from './pick';
import type { QuestTable } from './useQuestPlay';

export type Panels = ReturnType<typeof usePanels>;

/** `h`: the hero whose turn it is (null on the foes'). */
export function usePanels(table: QuestTable, s: GameState, h: HeroState | null, startsWithIntro: boolean) {
  const [intro, setIntro] = useState(startsWithIntro);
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

  const dealer = h && trade ? tradersNear(s, boardOfState(s), h).find((x) => x.id === trade) : undefined;
  const talker = h && talk && folkNear(s, boardOfState(s), h).some((f) => f.id === talk) ? talk : undefined;
  // a level's choice waits: the hero it was opened for, else (unless put off this round) the active hero, else the first
  const waiting = s.phase === 'heroes' ? s.heroes.filter((x) => x.alive && table.mine(x.id) && pendingPicks(x) > 0) : [];
  const grower = waiting.find((x) => x.id === growFor) ?? (growLater !== s.round ? (waiting.find((x) => x.id === s.active) ?? waiting[0]) : undefined);

  /** Opens a trader's counter, if the active hero stands beside them. */
  const openTrade = useCallback(
    (id?: string) => {
      const cur = table.state();
      if (table.busy() || cur.phase !== 'heroes') return;
      const near = tradersNear(cur, boardOfState(cur), activeHero(cur));
      const met = id ? near.find((x) => x.id === id) : near[0];
      if (met) setTrade(met.id);
    },
    [table]
  );
  /** Speaks with a villager, if the active hero stands beside them. */
  const openTalk = useCallback(
    (id?: FolkId) => {
      const cur = table.state();
      if (table.busy() || cur.phase !== 'heroes') return;
      const near = folkNear(cur, boardOfState(cur), activeHero(cur));
      const met = id ? near.find((x) => x.id === id) : near[0];
      if (met) setTalk(met.id);
    },
    [table]
  );

  return {
    intro, setIntro, menu, setMenu, inventory, setInventory, levelMap, setLevelMap, setTrade, setTalk, dealer, talker, grower,
    openTrade,
    openTalk,
    meet: (met: Met) => ('trade' in met ? openTrade(met.trade) : openTalk(met.talk)),
    growNow: setGrowFor,
    putOffGrowth: () => {
      setGrowFor(null);
      setGrowLater(s.round);
    },
    /** Even one put off this round. */
    reopenGrowth: (id: HeroClass) => {
      setGrowLater(0);
      setGrowFor(id);
    },
    /** The intro or the menu is up: nothing else opens or answers. */
    covered: intro || menu,
    /** Nothing of the company's stands over the board. */
    clear: !intro && !menu && !inventory && !levelMap && !dealer && !talker,
  };
}
