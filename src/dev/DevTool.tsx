// The developer drawer (dev server only; the production build has none of it).
// Viewing tools (no fog, x-ray, whole map) change nothing. The first cheat turns the
// session into a sandbox: progress is no longer saved, and a reload restores the real save.
// English only: players never see it.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DREAD } from '../content/dread';
import { EVENT_CARDS } from '../content/events';
import { ITEMS } from '../content/items';
import { QUESTS, questById } from '../content/quests';
import type { Campaign } from '../engine/campaign';
import * as dev from '../engine/devOps';
import { passable } from '../engine/los';
import { beltCount, boardOfState, dreadLevel, heroById, isFree, onBoard, terrainAt } from '../engine/queries';
import type { Ctx } from '../engine/reducer';
import {
  BELT_ITEMS,
  BeltItem,
  ConsumableId,
  DX,
  DY,
  ELITE_TRAITS,
  EliteTrait,
  GameState,
  HERO_ORDER,
  HeroClass,
  ItemId,
  PartyHero,
  Terrain,
  TERRAINS,
  TRINKETS,
  TrinketId,
} from '../engine/types';
import { inSandbox, setSandbox } from '../game/storage';
import { t } from '../i18n';
import { monsterName, tr } from '../ui/text';
import { useDevBridge } from './bridge';
import { frameWholeMap, XRay, XRAY_COLORS } from './xray';

const BELT: Array<[ConsumableId, string]> = [
  ['draught', 'Draughts'],
  ['holy_water', 'Holy water'],
  ['trap_kit', 'Trap kits'],
  ['fire_flask', 'Fire flasks'],
  ['smoke_bomb', 'Smoke bombs'],
  ['ember_scroll', 'Ember scrolls'],
  ['lantern_oil', 'Lantern oil'],
];
const carried = (p: PartyHero, id: ConsumableId) =>
  id === 'draught' ? p.draughts : id === 'holy_water' ? p.holyWater : id === 'trap_kit' ? p.trapKits : beltCount(p, id as BeltItem);

/** Drops a loot pile (gold and one of each belt item) on a free tile next to the hero, as a slain foe would. */
const dropLoot = (who: HeroClass) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'the hero is not on the board';
  for (let d = 0; d < 4; d++) {
    const x = h.x + DX[d];
    const y = h.y + DY[d];
    if (!passable(ctx.b, ctx.s.doors, h.x, h.y, d) || !isFree(ctx.s, ctx.b, x, y) || ctx.s.loot.some((l) => l.x === x && l.y === y)) continue;
    const pile = { id: `l${ctx.s.nextId++}`, x, y, gold: 25, items: BELT_ITEMS.slice() };
    ctx.s.loot.push(pile);
    ctx.ev.push({ t: 'loot', ...pile, items: pile.items.slice(), from: '' });
    return;
  }
  return 'no free tile next to the hero';
};
const SLOTS: Array<[dev.GearSlot, string]> = [
  ['weapon', 'Weapon'],
  ['helm', 'Helm'],
  ['shield', 'Shield'],
  ['body', 'Body'],
];

function Btn(props: { onClick(): void; children: ReactNode; on?: boolean; disabled?: boolean; danger?: boolean; title?: string }) {
  return (
    <button
      className={`f-btn !min-h-8 !px-2.5 !py-1 !text-[0.72rem] !tracking-[0.04em] ${props.danger ? '!text-[#ff9a8a]' : ''}`}
      aria-pressed={props.on === undefined ? undefined : props.on}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

function Section(props: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={props.open ?? true} className="border-t border-[#3a3029] py-2">
      <summary className="f-kicker cursor-pointer py-1 select-none">{props.title}</summary>
      <div className="flex flex-col gap-2 pt-1">{props.children}</div>
    </details>
  );
}

const Row = (props: { label?: ReactNode; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {props.label != null && <span className="min-w-[5.5rem] text-[0.8rem] text-[#cdbb98]">{props.label}</span>}
    {props.children}
  </div>
);

const heroName = (c: HeroClass) => t(`hero.${c}.name`);
const selectCls = 'f-socket min-w-0 flex-1 bg-[#15110e] px-2 py-1 text-[0.82rem] text-[#f6e2bb]';

/** The trinket a hero wears: '' for none. */
function TrinketSelect(props: { value?: TrinketId; onChange(id: TrinketId | null): void }) {
  return (
    <select className={selectCls} value={props.value ?? ''} onChange={(e) => props.onChange((e.target.value || null) as TrinketId | null)} aria-label="Trinket">
      <option value="">none</option>
      {TRINKETS.map((id) => (
        <option key={id} value={id}>
          {t(`item.${id}.name`)}
        </option>
      ))}
    </select>
  );
}
const itemName = (id: ItemId) => t(`item.${id}.name`);
const narrow = () => window.innerWidth < 760;

export default function DevTool() {
  const b = useDevBridge();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<HeroClass>('sellsword');
  const [reveal, setReveal] = useState(false);
  const [xray, setXray] = useState(false);
  // the next tap on the board: moves the selected hero there, or changes that tile's terrain
  const [picking, setPicking] = useState<null | 'teleport' | 'terrain'>(null);
  const teleporting = picking === 'teleport';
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const hpart = campaign?.party.find((p) => p.cls === sel) ?? null;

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

          {s && world && (
            <>
              <Section title="Map">
                <Row>
                  <Btn on={reveal} onClick={() => setReveal((v) => !v)}>
                    No fog
                  </Btn>
                  <Btn on={xray} onClick={() => setXray((v) => !v)}>
                    X-ray
                  </Btn>
                  <Btn
                    onClick={() => {
                      frameWholeMap(world, s);
                      if (narrow()) setOpen(false);
                    }}
                  >
                    Whole map
                  </Btn>
                </Row>
                {xray && (
                  <p className="text-[0.74rem] text-[#8f8068]">
                    <span style={{ color: XRAY_COLORS.door }}>■ secret door</span> · <span style={{ color: XRAY_COLORS.trap }}>○ hidden trap</span> ·{' '}
                    <span style={{ color: XRAY_COLORS.chest }}>◆ chest</span> · <span style={{ color: XRAY_COLORS.chestTrap }}>◆ trapped chest</span>
                  </p>
                )}
                <p className="f-kicker !text-[0.62rem]">Monsters</p>
                <ul className="flex flex-col gap-1">
                  {s.monsters.map((m) => (
                    <li key={m.id} className={`flex items-center gap-1.5 text-[0.78rem] ${m.alive ? '' : 'opacity-40'}`}>
                      <span className="min-w-0 flex-1 truncate">
                        <b className="font-display">{tr(monsterName(m))}</b> ({m.x},{m.y}) · {m.body}/{m.maxBody} · A{m.atk} D{m.def}
                        {m.alive && !m.aware && ' · asleep'}
                        {m.lurking && ' · lurking'}
                        {m.ritual !== undefined && ' · ritual'}
                        {m.risen && ' · risen'}
                        {m.frozen && ' · frozen'}
                        {!m.alive && (s.bones.some((bn) => bn.id === m.id) ? ' · bones' : ' · dead')}
                      </span>
                      {m.alive && (
                        <>
                          {!m.boss && (
                            <select
                              className="f-socket w-[4.6rem] shrink-0 bg-[#15110e] px-1 py-1 text-[0.72rem] text-[#f6e2bb]"
                              value={m.elite ?? ''}
                              disabled={busy}
                              onChange={(e) => e.target.value && void cheat(dev.makeElite(m.id, e.target.value as EliteTrait))}
                              aria-label="Make elite"
                              title="Make elite"
                            >
                              <option value="">elite…</option>
                              {ELITE_TRAITS.map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          )}
                          <Btn onClick={() => look(m.x, m.y)}>Look</Btn>
                          <Btn danger disabled={busy} onClick={() => void cheat(dev.killMonster(m.id))}>
                            Kill
                          </Btn>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                {s.pieces.length > 0 && (
                  <>
                    <p className="f-kicker !text-[0.62rem]">Things to use</p>
                    <ul className="flex flex-col gap-1 text-[0.78rem]">
                      {s.pieces.map((pc) => (
                        <li key={pc.id} className={`flex items-center gap-1.5 ${pc.gone ? 'opacity-40' : ''}`}>
                          <span className="min-w-0 flex-1">
                            {t(`piece.${pc.type}`)} {pc.id} ({pc.x},{pc.y})
                            {pc.tiles && ` · ${pc.tiles.length} tiles`}
                            {pc.type === 'lever' && ` · ${pc.door} ${pc.on ? 'up' : 'down'}`}
                            {pc.gone && ' · gone'}
                          </span>
                          <Btn onClick={() => look(pc.x, pc.y)}>Look</Btn>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="f-kicker !text-[0.62rem]">Chests, loot and hidden things</p>
                <ul className="flex flex-col gap-1 text-[0.78rem]">
                  {s.loot.map((l) => (
                    <li key={l.id} className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1">
                        Loot ({l.x},{l.y}) · {l.gold} gold
                        {l.items.length > 0 && ` · ${l.items.map((i) => itemName(i)).join(', ')}`}
                      </span>
                      <Btn onClick={() => look(l.x, l.y)}>Look</Btn>
                    </li>
                  ))}
                  {s.chests.map((c) => (
                    <li key={c.id} className={`flex items-center gap-1.5 ${c.opened ? 'opacity-40' : ''}`}>
                      <span className="min-w-0 flex-1">
                        Chest ({c.x},{c.y}) · {c.gold} gold
                        {c.items.length > 0 && ` · ${c.items.map((i) => itemName(i)).join(', ')}`}
                        {c.relic && ` · relic`}
                        {c.trap > 0 && ` · trap ${c.trap}`}
                        {c.opened && ' · opened'}
                      </span>
                      <Btn onClick={() => look(c.x, c.y)}>Look</Btn>
                    </li>
                  ))}
                  {s.doors
                    .filter((d) => d.secret && !d.found)
                    .map((d) => (
                      <li key={d.id} className="flex items-center gap-1.5">
                        <span className="flex-1">
                          Secret door ({d.x},{d.y})
                        </span>
                        <Btn onClick={() => look(d.x, d.y)}>Look</Btn>
                      </li>
                    ))}
                  {s.traps
                    .filter((tr) => !tr.found && !tr.spent)
                    .map((tr) => (
                      <li key={tr.id} className="flex items-center gap-1.5">
                        <span className="flex-1">
                          Hidden {tr.type} trap ({tr.x},{tr.y})
                        </span>
                        <Btn onClick={() => look(tr.x, tr.y)}>Look</Btn>
                      </li>
                    ))}
                </ul>
              </Section>

              {h && (
                <Section title={`Hero · ${heroName(h.id)}`}>
                  <Row label={`Gold ${h.gold}`}>
                    {[-10, 10, 50, 100].map((n) => (
                      <Btn key={n} onClick={() => void cheat(dev.addGold(sel, n))}>
                        {n > 0 ? `+${n}` : n}
                      </Btn>
                    ))}
                    <Btn onClick={() => void cheat(dev.addGold('all', 100))}>All +100</Btn>
                  </Row>
                  <Row label={`Body ${Math.max(0, h.body)}/${h.maxBody}`}>
                    <Btn onClick={() => void cheat(dev.changeBody(sel, -1))}>−1</Btn>
                    <Btn onClick={() => void cheat(dev.changeBody(sel, 1))}>+1</Btn>
                    <Btn onClick={() => void cheat(dev.healFull(sel))}>{onBoard(h) ? 'Full' : 'Revive'}</Btn>
                    <Btn onClick={() => void cheat(dev.healFull('all'))}>All full</Btn>
                  </Row>
                  {BELT.map(([id, label]) => (
                    <Row key={id} label={`${label} ${carried(h, id)}`}>
                      <Btn onClick={() => void cheat(dev.giveConsumable(sel, id, -1))}>−1</Btn>
                      <Btn onClick={() => void cheat(dev.giveConsumable(sel, id, 1))}>+1</Btn>
                    </Row>
                  ))}
                  <GearRows cls={h.cls} worn={h.equipment} onEquip={(i) => void cheat(dev.equip(sel, i))} onRemove={(sl) => void cheat(dev.unequipSlot(sel, sl))} />
                  <Row label={`Trinket${h.sigilUsed ? ' (sigil spent)' : ''}`}>
                    <TrinketSelect value={h.trinket} onChange={(id) => void cheat(dev.giveTrinket(sel, id))} />
                  </Row>
                  <Row>
                    <Btn disabled={busy || s.phase !== 'heroes'} onClick={() => void cheat(dev.offerTrinkets(sel))} title="As a reliquary would">
                      Offer trinkets to {heroName(sel)}
                    </Btn>
                  </Row>
                  <Row>
                    <Btn onClick={() => void cheat(dev.restoreSpells(sel))} disabled={!h.usedSpells.length}>
                      Restore spells
                    </Btn>
                    <Btn on={Boolean(s.dev?.invulnerable)} onClick={() => void cheat(dev.setInvulnerable(!s.dev?.invulnerable))}>
                      Invulnerable (all)
                    </Btn>
                  </Row>
                  <Row>
                    <Btn disabled={busy} onClick={() => void cheat(dropLoot(sel))} title="25 gold and one of each belt item, on a free tile next to the hero">
                      Drop loot next to {heroName(sel)}
                    </Btn>
                  </Row>
                </Section>
              )}

              <Section title="Turn and quest">
                <Row>
                  <Btn disabled={busy} onClick={() => void cheat(dev.extraMove(sel, 6))}>
                    +6 move
                  </Btn>
                  <Btn disabled={busy} onClick={() => void cheat(dev.freshAction(sel))}>
                    Fresh action
                  </Btn>
                  <Btn
                    on={teleporting}
                    disabled={busy}
                    onClick={() => {
                      setPicking((v) => (v === 'teleport' ? null : 'teleport'));
                      if (narrow()) setOpen(false);
                    }}
                  >
                    Move {heroName(sel)}: tap a tile
                  </Btn>
                </Row>
                <Row>
                  <Btn disabled={busy || s.phase !== 'heroes'} onClick={() => void cheat(dev.skipEnemyTurn())}>
                    Skip enemy turn
                  </Btn>
                  <Btn danger disabled={busy} onClick={() => void cheat(dev.killAll())}>
                    Kill all monsters
                  </Btn>
                </Row>
                <Row>
                  <Btn disabled={busy} onClick={() => void cheat(dev.winQuest())}>
                    Win quest
                  </Btn>
                  <Btn danger disabled={busy} onClick={() => void cheat(dev.loseQuest())}>
                    Lose quest
                  </Btn>
                </Row>
                <Row label="Seed">
                  <SeedInput value={seed} onChange={setSeed} />
                  <Btn
                    onClick={() => {
                      enterSandbox();
                      b.app?.startQuest(s.questId, seedNum());
                    }}
                  >
                    Restart quest
                  </Btn>
                </Row>
                <p className="text-[0.74rem] text-[#8f8068]">The seed sets the dice and the treasure deck; the map itself is fixed per quest.</p>
              </Section>

              <Section title="Tide, events and terrain">
                <Row label={`Tide ${s.dread}/${DREAD.max} · L${dreadLevel(s)}`}>
                  <Btn disabled={busy} onClick={() => void cheat(dev.setDread(s.dread - 3))}>
                    −3
                  </Btn>
                  <Btn disabled={busy} onClick={() => void cheat(dev.setDread(s.dread + 3))}>
                    +3
                  </Btn>
                  <Btn disabled={busy} onClick={() => void cheat(dev.setDread(0))}>
                    0
                  </Btn>
                  <Btn disabled={busy} onClick={() => void cheat(dev.setDread(DREAD.max))}>
                    Max
                  </Btn>
                </Row>
                <Row label="Event">
                  <select
                    className="f-socket min-w-0 flex-1 bg-[#15110e] px-2 py-1 text-[0.82rem] text-[#f6e2bb]"
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                    aria-label="Event card"
                  >
                    {EVENT_CARDS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {t(`event.${c.id}`)} ({c.biome ?? 'shared'})
                      </option>
                    ))}
                  </select>
                  <Btn disabled={busy || s.phase !== 'heroes'} onClick={() => void cheat(dev.drawEvent(eventId))}>
                    Draw
                  </Btn>
                </Row>
                <Row label="Terrain">
                  <select
                    className="f-socket min-w-0 flex-1 bg-[#15110e] px-2 py-1 text-[0.82rem] text-[#f6e2bb]"
                    value={ground}
                    onChange={(e) => setGround(e.target.value as Terrain | '')}
                    aria-label="Terrain"
                  >
                    <option value="">plain</option>
                    {TERRAINS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </Row>
                <Row>
                  {h && (
                    <Btn disabled={busy || !onBoard(h)} onClick={() => void cheat(dev.setTerrain(h.x, h.y, ground || null))} title={`Now: ${terrainAt(s, h.x, h.y) ?? 'plain'}`}>
                      At {heroName(sel)}
                    </Btn>
                  )}
                  <Btn
                    on={picking === 'terrain'}
                    disabled={busy}
                    onClick={() => {
                      setPicking((v) => (v === 'terrain' ? null : 'terrain'));
                      if (narrow()) setOpen(false);
                    }}
                  >
                    Tap a tile
                  </Btn>
                </Row>
                <Row label="Places">
                  <Btn
                    danger
                    disabled={busy || questById(s.questId).objective.kind !== 'slayEscape' || s.collapse !== null}
                    onClick={() => void cheat(dev.beginCollapse())}
                    title={s.collapse ? `Collapsing since round ${s.collapse.from}` : 'As if the warden had fallen (slay-and-escape quests only)'}
                  >
                    Begin collapse
                  </Btn>
                </Row>
                <Row label="Raise water">
                  <span className="text-[0.74rem] text-[#8f8068]">tiles</span>
                  <SeedInput value={spread} onChange={setSpread} label="Tiles that flood" narrow />
                  <span className="text-[0.74rem] text-[#8f8068]">chill</span>
                  <SeedInput value={chill} onChange={setChill} label="Chill damage" narrow />
                  <Btn disabled={busy} onClick={() => void cheat(dev.raiseWater(Number(spread), Number(chill) || 0))} title="Floods plain tiles next to water; heroes in water take the chill">
                    Raise
                  </Btn>
                </Row>
              </Section>
            </>
          )}

          {!s && (
            <Section title="Campaign">
              {campaign ? (
                <>
                  <Row label="Party gold">
                    <Btn onClick={() => camp((c) => dev.campaignGold(c, 100))}>+100 each</Btn>
                    <Btn onClick={() => camp((c) => dev.campaignGold(c, 1000))}>+1000 each</Btn>
                  </Row>
                  <Row label="Belt, all">
                    {BELT.map(([id, label]) => (
                      <Btn key={id} onClick={() => camp((c) => dev.campaignConsumable(c, 'all', id, 1))}>
                        +1 {label.toLowerCase()}
                      </Btn>
                    ))}
                  </Row>
                  {hpart && (
                    <GearRows
                      cls={hpart.cls}
                      worn={hpart.equipment}
                      onEquip={(i) => camp((c) => dev.campaignEquip(c, sel, i))}
                      onRemove={(sl) => camp((c) => ({ ...c, party: c.party.map((p) => (p.cls === sel ? dev.unequip(p, sl) : p)) }))}
                    />
                  )}
                  {hpart && (
                    <Row label="Trinket">
                      <TrinketSelect value={hpart.trinket} onChange={(id) => camp((c) => dev.campaignTrinket(c, sel, id))} />
                    </Row>
                  )}
                  <Row>
                    <Btn onClick={() => camp(dev.unlockAll)}>Unlock all quests</Btn>
                  </Row>
                  <Row label="Seed">
                    <SeedInput value={seed} onChange={setSeed} />
                  </Row>
                  <ul className="flex flex-col gap-1">
                    {QUESTS.map((q, i) => (
                      <li key={q.id} className="flex items-center gap-1.5 text-[0.8rem]">
                        <span className="min-w-0 flex-1 truncate">
                          {i + 1}. {t(`quest.${q.id}.title`)}
                        </span>
                        <Btn
                          onClick={() => {
                            enterSandbox();
                            b.app?.startQuest(q.id, seedNum());
                            setOpen(false);
                          }}
                        >
                          Start
                        </Btn>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-[0.8rem] text-[#8f8068]">No campaign yet.</p>
              )}
              <Row>
                <Btn
                  danger
                  onClick={() => {
                    enterSandbox();
                    b.app?.newCampaign();
                  }}
                >
                  New sandbox campaign
                </Btn>
              </Row>
            </Section>
          )}
        </div>
      </aside>
    </>
  );
}

function SeedInput(props: { value: string; onChange(v: string): void; label?: string; narrow?: boolean }) {
  return (
    <input
      className={`f-socket bg-transparent px-2 py-1 text-[0.85rem] text-[#f6e2bb] ${props.narrow ? 'w-12' : 'w-24'}`}
      inputMode="numeric"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value.replace(/[^0-9]/g, ''))}
      aria-label={props.label ?? 'Seed'}
    />
  );
}

function GearRows(props: { cls: HeroClass; worn: GameState['heroes'][number]['equipment']; onEquip(i: ItemId): void; onRemove(s: dev.GearSlot): void }) {
  const allowed = dev.allowedGear(props.cls);
  const current = (slot: dev.GearSlot): ItemId | '' => {
    const e = props.worn;
    if (slot === 'weapon') return e.weapon ?? '';
    if (slot === 'helm') return e.helm ? 'helm' : '';
    if (slot === 'shield') return e.shield ? 'buckler' : '';
    return e.body ?? '';
  };
  return (
    <>
      {SLOTS.map(([slot, label]) => {
        const options = allowed.filter((id) => ITEMS[id].slot === slot);
        if (!options.length) return null;
        return (
          <Row key={slot} label={label}>
            <select
              className="f-socket min-w-0 flex-1 bg-[#15110e] px-2 py-1 text-[0.82rem] text-[#f6e2bb]"
              value={current(slot)}
              onChange={(e) => (e.target.value ? props.onEquip(e.target.value as ItemId) : props.onRemove(slot))}
              aria-label={label}
            >
              <option value="">none</option>
              {options.map((id) => (
                <option key={id} value={id}>
                  {itemName(id)}
                </option>
              ))}
            </select>
          </Row>
        );
      })}
    </>
  );
}
