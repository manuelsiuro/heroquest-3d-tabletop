// The dialogs over the table: those usePanels has open, then the offers that wait for a calm moment.
import type { RefObject } from 'react';
import { heroById } from '../../../engine/queries';
import type { GameState, HeroState } from '../../../engine/types';
import { audio } from '../../../game/audio';
import type { Board } from './board';
import { GameMenu } from '../../hud/GameMenu';
import { LevelUpChoice } from '../../hud/Growth';
import { Inventory } from '../../hud/Inventory';
import { LevelMap } from '../../hud/LevelMap';
import { TalkPanel } from '../../hud/TalkPanel';
import { TradePanel } from '../../hud/TradePanel';
import { TrinketOffer } from '../../hud/TrinketOffer';
import type { useOrders } from './useOrders';
import type { RemoteQuest } from './remote';
import type { Panels } from './usePanels';
import type { QuestTable } from './useQuestPlay';

export function GamePanels({ s, h, busy, table, panels, orders, world, onHelp, onSettings, onExit, leave, remote }: {
  s: GameState;
  h: HeroState | null;
  busy: boolean;
  table: QuestTable;
  panels: Panels;
  orders: ReturnType<typeof useOrders>;
  world: RefObject<Board | null>;
  onHelp(): void;
  onSettings(): void;
  onExit(): void;
  /** What leaving the screen is called where the quest goes on without it (none: it is given up). */
  leave?: string;
  remote?: RemoteQuest;
}) {
  const { dispatch } = table;
  const { covered, dealer, talker, grower, inventory, setInventory, setMenu, setLevelMap } = panels;
  const calm = panels.clear && !busy;
  return (
    <>
      {panels.levelMap && !covered && (
        <LevelMap
          state={s}
          onClose={() => setLevelMap(false)}
          onFocus={(x, y) => {
            world.current?.focus(x, y);
            setLevelMap(false);
          }}
        />
      )}
      {inventory && !covered && (
        <Inventory
          state={s}
          hero={inventory}
          busy={busy}
          onSwitch={setInventory}
          onClose={() => setInventory(null)}
          onUse={(what) => {
            setInventory(null);
            if (what === 'drink' || what === 'holy') orders.act(what);
            else orders.applyBelt(what);
          }}
          finds={{
            wear: (hero, find) => void dispatch({ a: 'wearFind', hero, find }),
            shed: (hero, slot) => void dispatch({ a: 'shedFind', hero, slot }),
            give: (hero, to, find) => void dispatch({ a: 'giveFind', hero, to, find }),
            look: table.look,
            use: (find) => {
              setInventory(null);
              orders.applyFind(find);
            },
          }}
          onGrow={(id) => {
            setInventory(null);
            panels.growNow(id);
          }}
        />
      )}

      {dealer && h && !covered && (
        <TradePanel
          state={s}
          hero={h.id}
          trader={dealer}
          busy={busy}
          onBuy={(offer) => void dispatch({ a: 'buy', hero: h.id, trader: dealer.id, offer })}
          onSell={async (list) => {
            for (const goods of list) await dispatch({ a: 'sell', hero: h.id, trader: dealer.id, goods });
          }}
          onClose={() => panels.setTrade(null)}
        />
      )}

      {talker && h && !covered && (
        <TalkPanel key={talker} state={s} hero={h} folk={talker} busy={busy} onAnswer={(node, reply) => dispatch({ a: 'talk', hero: h.id, folk: talker, node, reply })} onClose={() => panels.setTalk(null)} onPage={remote && ((node) => remote.onTalk(node === null ? null : { hero: h.id, folk: talker, node }))} />
      )}
      {/* (a shared screen shows the talk that a player has on their phone) */}
      {remote?.talk && <TalkPanel key={`told ${remote.talk.folk}`} state={s} hero={heroById(s, remote.talk.hero)} folk={remote.talk.folk} page={remote.talk.node} busy onAnswer={async () => null} onClose={() => {}} />}

      {/* a trinket offer waits for the step's animation, and for the menu, the panels and the map to close */}
      {s.offer && table.mine(s.offer.hero) && s.phase === 'heroes' && calm && (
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
      {grower && !s.offer && calm && (
        <LevelUpChoice
          key={`${grower.id}-${grower.growth!.picks.length}`}
          hero={grower}
          onPick={(gain) => {
            audio.play('select');
            void dispatch({ a: 'grow', hero: grower.id, gain });
          }}
          onLater={panels.putOffGrowth}
        />
      )}

      {panels.menu && (
        <GameMenu
          leave={leave}
          onResume={() => setMenu(false)}
          onHelp={() => {
            setMenu(false);
            onHelp();
          }}
          onSettings={() => {
            setMenu(false);
            onSettings();
          }}
          onLeave={() => {
            if (!leave) audio.stopMusic();
            onExit();
          }}
        />
      )}
    </>
  );
}
