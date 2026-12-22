// The developer drawer (dev server only; the production build has none of it).
// Viewing tools (no fog, x-ray, whole map) change nothing. The first cheat turns the
// session into a sandbox: progress is no longer saved, and a reload restores the real save.
// English only: players never see it.

import { FindsSection } from './findsSection';
import { useEffect, useRef, useState } from 'react';
import { EVENT_CARDS } from '../content/events';
import { newCampaign, type Campaign } from '../engine/campaign';
import * as dev from '../engine/devOps';
import { boardOfState, heroById } from '../engine/queries';
import type { Ctx } from '../engine/ctx';
import { HERO_ORDER, HeroClass, Terrain } from '../engine/types';
import { inSandbox, setSandbox } from '../game/storage';
import { useDevBridge } from './bridge';
import { Btn, heroName, narrow } from './controls';
import { CampaignSection, HeroSection, MapSection, type Picking, type QuestDrawer, TideSection, TurnSection } from './sections';
import { DoorsSection } from './doorsSection';
import { EnemiesSection } from './enemiesSection';
import { SidequestSection } from './sidequestSection';
import { XRay } from './xray';
import { RoomsSection, ShapeTint } from './roomsSection';
import { LootSection } from './lootSection';
import { XpSection } from './xpSection';

export default function DevTool() {
  const b = useDevBridge();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<HeroClass>('sellsword');
  const [reveal, setReveal] = useState(false);
  const [xray, setXray] = useState(false);
  // the room shapes' tint (roomsSection.tsx): kept here, as the drawer unmounts when it closes
  const [tint, setTint] = useState(false);
  // the next tap on the board: moves the selected hero there, or changes that tile's terrain
  const [picking, setPicking] = useState<Picking>(null);
  const [eventId, setEventId] = useState<string>(EVENT_CARDS[0].id);
  const [ground, setGround] = useState<Terrain | ''>('rubble');
  const [seed, setSeed] = useState('1');
  // rising water: how many tiles flood, and the chill dealt to heroes standing in water
  const [spread, setSpread] = useState('5');
  const [chill, setChill] = useState('1');
  const xrayRef = useRef<XRay | null>(null);

  const game = b.game;
  const s = game?.state() ?? null;
  const world = game?.world() ?? null;
  const busy = game?.busy() ?? false;
  const campaign = b.app?.campaign() ?? null;
  const sandbox = inSandbox();

  // ` (² on a French keyboard) opens and closes the drawer
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.code !== 'Backquote' || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // viewing tools follow the quest's 3D world (a new quest starts with them off)
  useEffect(() => {
    if (!world) {
      setReveal(false);
      setXray(false);
      setPicking(null);
    }
  }, [world]);
  useEffect(() => {
    world?.setReveal(reveal);
  }, [world, reveal]);
  useEffect(() => {
    if (!world || !xray) return;
    const x = new XRay(world);
    xrayRef.current = x;
    return () => {
      x.dispose();
      xrayRef.current = null;
    };
  }, [world, xray]);
  useEffect(() => {
    if (s) xrayRef.current?.update(s);
  }, [s, xray, world]);
  const questId = s?.questId;
  useEffect(() => {
    if (!world || !tint || !s) return;
    const t = new ShapeTint(world, s);
    return () => t.dispose();
    // the tint follows the floor, not every move
  }, [world, tint, questId]);

  // a hero the drawer points at must be in this quest
  useEffect(() => {
    if (s && !s.heroes.some((h) => h.id === sel)) setSel(s.active);
  }, [s, sel]);

  // teleport or terrain: the next tap on the board picks the tile
  useEffect(() => {
    if (!picking || !game) {
      b.pick = null;
      return;
    }
    b.pick = (p) => {
      if (p.tile == null) return true;
      const cur = game.state();
      const w = boardOfState(cur).w;
      setPicking(null);
      const x = p.tile % w;
      const y = Math.floor(p.tile / w);
      void cheat(picking === 'teleport' ? dev.teleport(sel, x, y) : dev.setTerrain(x, y, ground || null));
      return true;
    };
    return () => {
      b.pick = null;
    };
  }, [picking, game, sel, ground]);

  const enterSandbox = () => {
    if (!inSandbox()) setSandbox(true);
    b.changed();
  };
  async function cheat(fn: (ctx: Ctx) => string | void) {
    if (!b.game) return;
    enterSandbox();
    const err = await b.game.run(fn);
    setMsg(err ? `Refused: ${err}` : null);
  }
  const camp = (f: (c: Campaign) => Campaign) => {
    const c = b.app?.campaign();
    if (!c) return;
    enterSandbox();
    b.app!.setCampaign(f(c));
  };
  const look = (x: number, y: number) => {
    if (!world || !s) return;
    world.focus(x, y);
    if (narrow()) setOpen(false);
  };
  const seedNum = () => Math.abs(Math.floor(Number(seed))) || 1;
  const startQuest = (id: string) => {
    enterSandbox();
    // a quest is played by a campaign's company: none yet (the title screen), a new sandbox one
    if (b.app && !b.app.campaign()) b.app.setCampaign(newCampaign());
    b.app?.startQuest(id, seedNum());
  };

  const tab = (
    <button
      className={`forge-ui f-plate fixed top-1/2 right-0 z-[80] -translate-y-1/2 px-1.5 py-3 font-display text-[0.7rem] font-bold tracking-[0.18em] [writing-mode:vertical-rl] ${
        sandbox ? 'text-[#ff8a7a]' : 'text-[#e8c27a]'
      }`}
      onClick={() => setOpen((o) => !o)}
      title="Developer tool (` key)"
      aria-expanded={open}
    >
      {sandbox ? 'DEV · NOT SAVED' : 'DEV'}
    </button>
  );
  if (!open)
    return (
      <>
        {tab}
        {picking && (
          <div className="forge-ui f-plate fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 px-4 py-2 text-[0.85rem] text-[#eadbbf]" role="status">
            {picking === 'teleport' ? `Tap a floor tile to move ${heroName(sel)}` : `Tap a floor tile to make it ${ground || 'plain'}`} ·{' '}
            <button className="underline" onClick={() => setPicking(null)}>
              cancel
            </button>
          </div>
        )}
      </>
    );

  const h = s ? heroById(s, sel) : null;
  const hideOnNarrow = () => {
    if (narrow()) setOpen(false);
  };
  const d: QuestDrawer | null = s && world ? { s, world, sel, busy, cheat, look, hideOnNarrow } : null;

  return (
    <>
      {tab}
      <aside className="forge-ui f-panel anim-rise fixed top-2 right-8 bottom-2 z-[80] flex w-[min(390px,calc(100vw-40px))] flex-col [--fw:16px]" aria-label="Developer tool">
        <header className="flex items-center gap-2 px-4 pt-4 pb-2">
          <h2 className="f-title flex-1 text-[1.05rem]">Developer tool</h2>
          <button className="f-ghost" onClick={() => setOpen(false)} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="scroll-y flex-1 px-4 pb-6 text-[0.85rem] text-[#e6d6b8]">
          {sandbox ? (
            <div className="mb-2 rounded-sm border border-[#8a3a30] bg-[#2a1210] p-2 text-[0.8rem] text-[#ffb3a6]">
              Sandbox: nothing is saved this session.{' '}
              <button className="font-bold underline" onClick={() => location.reload()}>
                Reload the real save
              </button>
            </div>
          ) : (
            <p className="mb-2 text-[0.78rem] text-[#8f8068] italic">Viewing tools change nothing. Any cheat switches to a sandbox: the real save stays as it is.</p>
          )}
          {msg && <p className="mb-2 text-[0.8rem] text-[#ff9a8a]">{msg}</p>}

          {/* hero picker, shared by the hero, turn and campaign sections */}
          {(s || campaign) && (
            <div className="mb-1 flex flex-wrap gap-1.5" role="tablist" aria-label="Hero">
              {HERO_ORDER.filter((c) => (s ? s.heroes.some((x) => x.id === c) : campaign!.party.some((p) => p.cls === c))).map((c) => (
                <Btn key={c} on={c === sel} onClick={() => setSel(c)}>
                  {heroName(c)}
                </Btn>
              ))}
            </div>
          )}

          {d && (
            <>
              <MapSection d={d} reveal={[reveal, setReveal]} xray={[xray, setXray]} />
              {h && <HeroSection d={d} h={h} />}
              {h && <XpSection d={d} h={h} />}
              <TurnSection d={d} picking={[picking, setPicking]} seed={[seed, setSeed]} restart={() => startQuest(d.s.questId)} />
              <EnemiesSection d={d} />
              <TideSection
                d={d}
                h={h}
                picking={[picking, setPicking]}
                ground={[ground, setGround]}
                eventId={[eventId, setEventId]}
                spread={[spread, setSpread]}
                chill={[chill, setChill]}
              />
              <DoorsSection d={d} />
              <LootSection d={d} />
              <FindsSection d={d} />
            </>
          )}

          <RoomsSection d={d} start={startQuest} tint={[tint, setTint]} />
          <SidequestSection d={d} start={(id) => (startQuest(id), setOpen(false))} />

          {!s && (
            <CampaignSection
              campaign={campaign}
              sel={sel}
              camp={camp}
              seed={[seed, setSeed]}
              startQuest={(id) => {
                startQuest(id);
                setOpen(false);
              }}
              newCampaign={() => {
                enterSandbox();
                b.app?.newCampaign();
              }}
            />
          )}
        </div>
      </aside>
    </>
  );
}
