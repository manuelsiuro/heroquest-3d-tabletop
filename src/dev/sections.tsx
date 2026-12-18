// The sections of the developer drawer: the map, the selected hero, the turn, the tide and
// terrain (during a quest) and the campaign (between quests).
import type { Dispatch, SetStateAction } from 'react';
import { DREAD } from '../content/dread';
import { EVENT_CARDS } from '../content/events';
import { ITEMS } from '../content/items';
import { QUESTS, questById } from '../content/quests';
import type { Campaign } from '../engine/campaign';
import * as dev from '../engine/devOps';
import { passable } from '../engine/los';
import { beltCount, dreadLevel, heroById, isFree, onBoard, terrainAt } from '../engine/queries';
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
  HeroClass,
  HeroState,
  ItemId,
  PartyHero,
  Terrain,
  TERRAINS,
} from '../engine/types';
import { t } from '../i18n';
import type { World } from '../render/scene/world';
import { monsterName, tr } from '../ui/text';
import { Btn, GearRows, heroName, itemName, Row, Section, SeedInput, selectCls, TrinketSelect } from './controls';
import { frameWholeMap, XRAY_COLORS } from './xray';

/** A piece of drawer state and its setter, as useState returns them. */
export type State<T> = [T, Dispatch<SetStateAction<T>>];
/** What the next tap on the board does: move the selected hero there, or change that tile's terrain. */
export type Picking = null | 'teleport' | 'terrain';

/** What every section of a quest works with. */
export interface QuestDrawer {
  s: GameState;
  world: World;
  sel: HeroClass;
  busy: boolean;
  cheat(fn: (ctx: Ctx) => string | void): Promise<void>;
  /** Points the camera at a tile (and closes the drawer on a phone). */
  look(x: number, y: number): void;
  /** Closes the drawer on a phone, so the board can be seen. */
  hideOnNarrow(): void;
}

/** Every consumable (ITEMS order), with how many a hero carries. */
const BELT = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === 'consumable') as ConsumableId[];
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

export function MapSection({ d, reveal: [reveal, setReveal], xray: [xray, setXray] }: { d: QuestDrawer; reveal: State<boolean>; xray: State<boolean> }) {
  const { s, world, busy, cheat, look, hideOnNarrow } = d;
  return (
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
                hideOnNarrow();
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
  );
}

export function HeroSection({ d, h }: { d: QuestDrawer; h: HeroState }) {
  const { s, sel, busy, cheat } = d;
  return (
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
          {BELT.map((id) => (
            <Row key={id} label={`${itemName(id)} ${carried(h, id)}`}>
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
  );
}

export function TurnSection(props: { d: QuestDrawer; picking: State<Picking>; seed: State<string>; restart(): void }) {
  const { sel, busy, cheat, s, hideOnNarrow } = props.d;
  const [picking, setPicking] = props.picking;
  const [seed, setSeed] = props.seed;
  const { restart } = props;
  const teleporting = picking === 'teleport';
  return (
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
                hideOnNarrow();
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
              onClick={restart}
            >
              Restart quest
            </Btn>
          </Row>
          <p className="text-[0.74rem] text-[#8f8068]">The seed sets the dice and the treasure deck; the map itself is fixed per quest.</p>
        </Section>
  );
}

export function TideSection(props: {
  d: QuestDrawer;
  h: HeroState | null;
  picking: State<Picking>;
  ground: State<Terrain | ''>;
  eventId: State<string>;
  spread: State<string>;
  chill: State<string>;
}) {
  const { s, sel, busy, cheat, hideOnNarrow } = props.d;
  const { h } = props;
  const [picking, setPicking] = props.picking;
  const [ground, setGround] = props.ground;
  const [eventId, setEventId] = props.eventId;
  const [spread, setSpread] = props.spread;
  const [chill, setChill] = props.chill;
  return (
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
              className={selectCls}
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
              className={selectCls}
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
                hideOnNarrow();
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
  );
}

export function CampaignSection(props: {
  campaign: Campaign | null;
  sel: HeroClass;
  camp(f: (c: Campaign) => Campaign): void;
  seed: State<string>;
  startQuest(id: string): void;
  newCampaign(): void;
}) {
  const { campaign, sel, camp, startQuest, newCampaign } = props;
  const [seed, setSeed] = props.seed;
  const hpart = campaign?.party.find((p) => p.cls === sel) ?? null;
  return (
        <Section title="Campaign">
          {campaign ? (
            <>
              <Row label="Party gold">
                <Btn onClick={() => camp((c) => dev.campaignGold(c, 100))}>+100 each</Btn>
                <Btn onClick={() => camp((c) => dev.campaignGold(c, 1000))}>+1000 each</Btn>
              </Row>
              <Row label="Belt, all">
                {BELT.map((id) => (
                  <Btn key={id} onClick={() => camp((c) => dev.campaignConsumable(c, 'all', id, 1))}>
                    +1 {itemName(id)}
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
                      onClick={() => startQuest(q.id)}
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
              onClick={newCampaign}
            >
              New sandbox campaign
            </Btn>
          </Row>
        </Section>
  );
}
