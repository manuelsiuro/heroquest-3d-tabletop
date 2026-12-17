import { useState } from 'react';
import { HEROES } from '../../content/heroes';
import { CRIT_BONUS, DROP_CHANCE, LOOT } from '../../content/loot';
import { MONSTERS } from '../../content/monsters';
import { SCHOOLS, spellsOfSchool } from '../../content/spells';
import { CACHE_GOLD, CARDS } from '../../content/treasure';
import { COLLAPSE } from '../../content/collapse';
import { DREAD } from '../../content/dread';
import { QUESTS } from '../../content/quests';
import { EVENT_CARDS, EVENTS, ROOM, ROOM_WEIGHTS } from '../../content/events';
import { TERRAIN } from '../../content/terrain';
import { TRINKET, TRINKETS } from '../../content/trinkets';
import { ELITE, ELITE_TRAITS } from '../../content/elites';
import { BELT_ITEMS, HERO_ORDER, MonsterType, TERRAINS, type Biome, type PieceType, type Terrain } from '../../engine/types';
import { useSettings } from '../../game/settings';
import { keyLabel, t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { RuneFace, SchoolIcon } from '../components/art';
import { StatIcon } from '../forge/stats';
import { FramedPortrait } from '../forge/parts';
import { ItemArt } from '../forge/itemArt';
import { beltRule, eliteRule, eventIsGood, foeBehaviour, heroAbility, percent, pieceRule, spellDesc, trinketRule } from '../contentText';
import { tr } from '../text';
import { TIDE_COLORS } from '../hud/TideGauge';
import { TIDE_EFFECTS, TIDE_FALLS, tideRises } from '../tide';

const TABS = ['basics', 'combat', 'heroes', 'magic', 'loot', 'foes', 'dungeon', 'controls'] as const;
type Tab = (typeof TABS)[number];

function Section({ title, body }: { title: string; body: string }) {
  return (
    <section className="mb-4">
      <h3 className="f-title mb-1 text-[1.02rem]">{title}</h3>
      <p className="text-[0.95rem] leading-relaxed text-[#e3d3b4]">{body}</p>
    </section>
  );
}

/** A terrain's rule, its numbers from content/terrain.ts and content/dread.ts. */
function terrainRule(k: Terrain): string {
  if (k === 'water' || k === 'rubble') return t('help.terrain.rough', { n: TERRAIN.roughCost });
  if (k === 'embers') return t('help.terrain.embers', { n: TERRAIN.embersDamage });
  if (k === 'dark') return t('help.terrain.dark', { n: TERRAIN.darkSight, r: DREAD.kindleLight });
  return t('help.terrain.chasm');
}

/** A room surprise's outcome, its numbers from content/events.ts and content/dread.ts. */
function roomRule(k: (typeof ROOM_WEIGHTS)[number][0]): string {
  if (k === 'omen') return t('help.rooms.omen', { n: ROOM.omen });
  if (k === 'shrine') return t('help.rooms.shrine', { heal: ROOM.shrineHeal, n: -DREAD.shrine });
  if (k === 'cache') return t('help.rooms.cache', { min: ROOM.cacheMin, max: ROOM.cacheMin + ROOM.cacheStep * ROOM.cacheSteps });
  if (k === 'reliquary') return t('help.rooms.reliquary', { n: TRINKET.offer });
  return t(`help.rooms.${k}`);
}

/** The kinds of place beyond the vaults (0.9), each with a rule of its own. */
const PLACES: Biome[] = ['graveyard', 'cavern', 'sunken', 'ruin'];

/** A place's rule, its numbers from the content (the drowned quarter's rising water, the collapse). */
function placeRule(k: Biome): string {
  if (k === 'sunken') {
    const rise = QUESTS.find((q) => q.biome === 'sunken')?.triggers?.find((x) => x.flood && x.when.kind === 'every');
    const every = rise?.when.kind === 'every' ? rise.when : null;
    return t('help.place.sunken.body', {
      every: every?.n ?? 0,
      from: every?.from ?? every?.n ?? 0,
      spread: rise?.flood?.spread ?? 0,
      n: rise?.flood?.chill ?? 0,
      cost: TERRAIN.roughCost,
    });
  }
  if (k === 'ruin') return t('help.place.ruin.body', { band: COLLAPSE.band, safe: COLLAPSE.safe, n: COLLAPSE.tumbleDamage });
  return t(`help.place.${k}.body`);
}

const FOES: MonsterType[] = ['goblin', 'orc', 'skeleton', 'ghoul', 'hound', 'cultist', 'revenant', 'sentinel', 'hollow_king'];

/** Things to use in a room; a portcullis comes with its lever. */
const PIECES: PieceType[] = ['barrel', 'chandelier', 'lever', 'statue', 'bridge'];

export function Help({ onClose }: { onClose(): void }) {
  const lang = useLang();
  const pct = (p: number) => percent(p, lang);
  const { shapes } = useSettings();
  const [tab, setTab] = useState<Tab>('basics');
  return (
    <Modal title={t('help.title')} onClose={onClose} wide>
      <div role="tablist" aria-label={t('help.title')} className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            className={`f-choice min-h-10 px-3 font-display text-[0.8rem] font-bold tracking-wide ${tab === k ? 'is-on' : ''}`}
            onClick={() => setTab(k)}
          >
            {t(`help.tab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'basics' && (
          <>
            <Section title={t('help.turn.title')} body={t('help.turn.body')} />
            <Section title={t('help.move.title')} body={t('help.move.body')} />
            <Section title={t('help.doors.title')} body={t('help.doors.body')} />
            <Section title={t('help.search.title')} body={t('help.search.body')} />
            <Section title={t('help.camp.title')} body={t('help.camp.body')} />
          </>
        )}
        {tab === 'combat' && (
          <>
            <Section title={t('help.dice.title')} body={t('help.dice.body')} />
            <div className="mb-4 flex flex-wrap gap-3">
              {(['blade', 'sun', 'moon', 'star'] as const).map((f) => (
                <figure key={f} className="f-socket flex items-center gap-2 px-3 py-2">
                  <RuneFace face={f} size={30} shapes={shapes} />
                  <figcaption className="text-[0.92rem] text-[#e3d3b4]">
                    {t(`face.${f}`)}
                    <span className="block text-[0.75rem] text-[#a8977a]">
                      {f === 'blade' ? '×3 · ' + t('dice.attack') : f === 'sun' ? t('help.face.hero') : f === 'moon' ? t('help.face.foe') : t('help.face.both')}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
            <Section title={t('help.melee.title')} body={t('help.melee.body')} />
            <Section title={t('help.body.title')} body={t('help.body.body')} />
            <Section title={t('help.crit.title')} body={t('help.crit.body', { n: CRIT_BONUS })} />
          </>
        )}
        {tab === 'heroes' && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {HERO_ORDER.map((cls) => {
              const h = HEROES[cls];
              return (
                <li key={cls} className="f-socket flex gap-3 p-3">
                  <FramedPortrait cls={cls} size={56} />
                  <div className="min-w-0">
                    <p className="f-title text-[1rem]">
                      {t(`hero.${cls}.name`)} <span className="font-book text-[0.85rem] font-normal tracking-normal text-[#a8977a]">· {t(`hero.${cls}.class`)}</span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.8rem] text-[#cdbb98]">
                      {(
                        [
                          ['body', h.body],
                          ['mind', h.mind],
                          ['attack', h.atk],
                          ['defence', h.def],
                          ['speed', t('stat.speedValue', { n: h.speed })],
                        ] as const
                      ).map(([k, v]) => (
                        <span key={k} className="inline-flex items-center gap-1" title={t(`stat.${k}`)}>
                          <StatIcon stat={k} size={14} label={t(`stat.${k}`)} />
                          <span className="f-num">{v}</span>
                        </span>
                      ))}
                    </p>
                    <p className="mt-1 text-[0.92rem] text-[#e3d3b4]">{heroAbility(cls)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'magic' && (
          <>
            <p className="mb-3 text-[0.95rem] leading-relaxed text-[#e3d3b4]">{t('help.magic.body')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {SCHOOLS.map((sc) => (
                <section key={sc} className="f-socket p-3">
                  <h3 className="f-title mb-1 flex items-center gap-2 text-[1rem]">
                    <SchoolIcon school={sc} /> {t(`school.${sc}`)}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {spellsOfSchool(sc).map((sp) => (
                      <li key={sp.id} className="text-[0.9rem]">
                        <span className="font-bold text-[#f0dcb4]">{t(`spell.${sp.id}.name`)}</span> <span className="text-[#cdbb98]">{spellDesc(sp.id)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
        {tab === 'loot' && (
          <>
            <Section
              title={t('help.drops.title')}
              body={t('help.drops.body', {
                item: Math.round(LOOT.itemChance * 100),
                per: LOOT.goldPerBody,
                extra: LOOT.goldStep * LOOT.goldSteps,
                pity: LOOT.pity,
                boss: LOOT.bossGold,
              })}
            />
            <h4 className="f-kicker mb-1.5">{t('help.drops.chance')}</h4>
            <ul className="mb-5 flex flex-wrap gap-1.5">
              {FOES.map((m) => (
                <li key={m} className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
                  {t(`monster.${m}`)} <span className="f-num text-[#e8c27a]">{pct(DROP_CHANCE[m])}</span>
                </li>
              ))}
            </ul>
            <Section title={t('help.belt.title')} body={t('help.belt.body')} />
            <ul className="mb-5 grid gap-2.5 sm:grid-cols-2">
              {BELT_ITEMS.map((id) => (
                <li key={id} className="flex items-start gap-2.5">
                  <ItemArt id={id} size={48} />
                  <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
                    <span className="block font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</span>
                    {beltRule(id)}
                  </p>
                </li>
              ))}
            </ul>
            <Section title={t('help.trinkets.title')} body={t('help.trinkets.body', { n: TRINKET.offer })} />
            <ul className="mb-5 grid gap-2.5 sm:grid-cols-2">
              {TRINKETS.map((id) => (
                <li key={id} className="flex items-start gap-2.5">
                  <ItemArt id={id} size={48} />
                  <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
                    <span className="block font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</span>
                    {trinketRule(id)}
                  </p>
                </li>
              ))}
            </ul>
            <Section title={t('help.deck.title')} body={t('help.deck.body', { cards: CARDS.length, gold: CACHE_GOLD })} />
          </>
        )}
        {tab === 'foes' && (
          <>
            <p className="mb-3 text-[0.95rem] text-[#e3d3b4]">{t('help.foes.body')}</p>
            <table className="w-full text-left text-[0.9rem] text-[#e3d3b4]">
              <thead className="f-kicker !text-[0.58rem] !tracking-[0.08em]">
                <tr>
                  <th className="py-1 font-normal">{t('help.foe')}</th>
                  <th className="px-1 py-1 text-center font-normal" title={t('stat.body')}>
                    <StatIcon stat="body" size={15} label={t('stat.body')} className="justify-center" />
                  </th>
                  <th className="px-1 py-1 text-center font-normal" title={t('stat.attack')}>
                    <StatIcon stat="attack" size={15} label={t('stat.attack')} className="justify-center" />
                  </th>
                  <th className="px-1 py-1 text-center font-normal" title={t('stat.defence')}>
                    <StatIcon stat="defence" size={15} label={t('stat.defence')} className="justify-center" />
                  </th>
                  <th className="px-1 py-1 text-center font-normal" title={t('stat.mind')}>
                    <StatIcon stat="mind" size={15} label={t('stat.mind')} className="justify-center" />
                  </th>
                  <th className="px-1 py-1 text-center font-normal" title={t('stat.speed')}>
                    <StatIcon stat="speed" size={15} label={t('stat.speed')} className="justify-center" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {FOES.map((m) => {
                  const d = MONSTERS[m];
                  const ways = foeBehaviour(m);
                  return (
                    <tr key={m} className="border-t border-[rgba(200,160,110,0.14)]">
                      <td className="py-1.5">
                        <span className="font-bold text-[#f0dcb4]">{t(`monster.${m}`)}</span>
                        <span className="block text-[0.75rem] text-[#a8977a]">{t(`monster.${m}.lore`)}</span>
                        {ways && <span className="mt-0.5 block text-[0.8rem] leading-snug text-[#d9b277]">{ways}</span>}
                      </td>
                      <td className="f-num text-center">{d.body}</td>
                      <td className="f-num text-center">{d.atk}</td>
                      <td className="f-num text-center">{d.def}</td>
                      <td className="f-num text-center">{d.mind}</td>
                      <td className="f-num text-center">{d.speed}+</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-5">
              <Section
                title={t('help.elites.title')}
                body={t('help.elites.body', { body: ELITE.body, tide: -ELITE.tide, max: pct(Math.max(...ELITE.chance)), wander: pct(ELITE.tideChance) })}
              />
            </div>
            <ul className="mb-2 grid gap-1.5 sm:grid-cols-2">
              {ELITE_TRAITS.map((k) => (
                <li key={k} className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
                  <span className="block font-bold text-[#ffd29a]">{t(`elite.${k}`)}</span>
                  <span className="text-[#cdbb98]">{eliteRule(k)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === 'dungeon' && (
          <>
            <Section title={t('help.terrain.title')} body={t('help.terrain.body')} />
            <dl className="mb-5 grid gap-x-3 gap-y-1.5 text-[0.9rem] sm:grid-cols-[auto_1fr]">
              {TERRAINS.map((k) => (
                <div key={k} className="contents">
                  <dt className="font-bold text-[#f0dcb4]">{t(`terrain.${k}`)}</dt>
                  <dd className="mb-1 text-[#cdbb98] sm:mb-0">{terrainRule(k)}</dd>
                </div>
              ))}
            </dl>

            <Section title={t('help.pieces.title')} body={t('help.pieces.body')} />
            <dl className="mb-5 grid gap-x-3 gap-y-1.5 text-[0.9rem] sm:grid-cols-[auto_1fr]">
              {PIECES.map((k) => (
                <div key={k} className="contents">
                  <dt className="font-bold text-[#f0dcb4]">{t(`piece.${k}`)}</dt>
                  <dd className="mb-1 text-[#cdbb98] sm:mb-0">{pieceRule(k)}</dd>
                </div>
              ))}
            </dl>

            <Section title={t('help.tide.title')} body={t('help.tide.body', { max: DREAD.max })} />
            <p className="mb-3 -mt-2 text-[0.92rem] text-[#cdbb98]">{tr(tideRises())}</p>
            <h4 className="f-kicker mb-1.5">{t('help.tide.levels')}</h4>
            <ul className="mb-3 flex flex-col gap-1 text-[0.9rem]">
              {[0, ...DREAD.levels].map((from, level) => {
                const effect = TIDE_EFFECTS.find((e) => e.level === level);
                return (
                  <li key={level} className="flex flex-wrap items-baseline gap-x-2">
                    <span className="f-num w-5 text-right" style={{ color: TIDE_COLORS[level] }}>
                      {level}
                    </span>
                    <span className="font-bold" style={{ color: TIDE_COLORS[level] }}>
                      {t(`dread.level${level}`)}
                    </span>
                    <span className="text-[0.8rem] text-[#a8977a]">{t('help.tide.from', { n: from })}</span>
                    <span className="basis-full pl-7 text-[#cdbb98] sm:basis-auto sm:pl-0">{effect ? tr(effect.text) : t('help.tide.none')}</span>
                  </li>
                );
              })}
            </ul>
            <h4 className="f-kicker mb-1.5">{t('hud.tide.falls')}</h4>
            <ul className="mb-5 flex flex-wrap gap-1.5">
              {TIDE_FALLS.map((f) => (
                <li key={f.key} className="rounded-sm bg-black/35 px-2 py-1 text-[0.8rem] text-[#e3d3b4] shadow-[inset_0_1px_2px_#000]">
                  {t(f.key)} <span className="f-num text-[#9fd0ff]">−{f.n}</span>
                </li>
              ))}
            </ul>

            <Section title={t('help.light.title')} body={t('help.light.body', { kindle: -DREAD.kindle, r: DREAD.kindleLight, heal: ROOM.shrineHeal, shrine: -DREAD.shrine })} />

            <Section title={t('help.events.title')} body={t('help.events.body', { from: EVENTS.fromRound, n: EVENT_CARDS.filter((c) => !c.biome).length })} />
            <ul className="mb-5 grid gap-1.5 sm:grid-cols-2">
              {EVENT_CARDS.filter((c) => !c.biome).map((c) => (
                <li key={c.id} className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
                  <span className={`block font-bold ${eventIsGood(c.id) ? 'text-[#ffd59a]' : 'text-[#f0dcb4]'}`}>
                    {t(`event.${c.id}`)} <span className="f-num text-[0.78rem] font-normal text-[#a8977a]">×{c.copies}</span>
                  </span>
                  <span className="text-[#cdbb98]">{t(`event.${c.id}.desc`)}</span>
                </li>
              ))}
            </ul>

            <Section title={t('help.places.title')} body={t('help.places.body')} />
            <div className="mb-5 flex flex-col gap-4">
              {PLACES.map((k) => {
                const quest = QUESTS.find((q) => q.biome === k);
                return (
                  <section key={k}>
                    <h4 className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-bold text-[#f0dcb4]">{t(`help.place.${k}`)}</span>
                      {quest && <span className="text-[0.8rem] text-[#a8977a] italic">{t(`quest.${quest.id}.title`)}</span>}
                    </h4>
                    <p className="mb-1.5 text-[0.9rem] leading-relaxed text-[#cdbb98]">{placeRule(k)}</p>
                    <ul className="grid gap-1.5 sm:grid-cols-2">
                      {EVENT_CARDS.filter((c) => c.biome === k).map((c) => (
                        <li key={c.id} className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
                          <span className="block font-bold text-[#f0dcb4]">
                            {t(`event.${c.id}`)} <span className="f-num text-[0.78rem] font-normal text-[#a8977a]">×{c.copies}</span>
                          </span>
                          <span className="text-[#cdbb98]">{t(`event.${c.id}.desc`)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>

            <Section title={t('help.rooms.title')} body={t('help.rooms.body')} />
            <ul className="mb-2 flex flex-col gap-1 text-[0.9rem]">
              {ROOM_WEIGHTS.map(([k, w]) => (
                <li key={k}>
                  <span className="font-bold text-[#f0dcb4]">{t(`help.room.${k}`)}</span>{' '}
                  <span className="f-num text-[#e8c27a]">{pct(w / ROOM_WEIGHTS.reduce((a, [, x]) => a + x, 0))}</span>{' '}
                  <span className="text-[#cdbb98]">{roomRule(k)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === 'controls' && (
          <>
            <p className="mb-3 text-[0.95rem] leading-relaxed text-[#e3d3b4]">{t('help.controls.mouse')}</p>
            <h3 className="f-title mb-2 text-[1.02rem]">{t('help.controls.keys')}</h3>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-[0.92rem] text-[#e3d3b4]">
              {(
                [
                  [['Digit1', 'Digit2', 'Digit3', 'Digit4'], 'help.key.heroes'],
                  [['KeyR'], 'help.key.roll'],
                  [['KeyF'], 'help.key.attack'],
                  [['KeyC'], 'help.key.spells'],
                  [['KeyT'], 'help.key.treasure'],
                  [['KeyP'], 'help.key.traps'],
                  [['KeyE'], 'help.key.use'],
                  [['KeyO'], 'help.key.door'],
                  [['KeyD'], 'help.key.drink'],
                  [['KeyB'], 'help.key.belt'],
                  [['KeyI'], 'help.key.inventory'],
                  [['Space'], 'help.key.end'],
                  [['KeyV'], 'help.key.camera'],
                  [['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'], 'help.key.pan'],
                  [['Comma', 'Period'], 'help.key.rotate'],
                  [['Equal', 'Minus'], 'help.key.zoom'],
                  [['Escape'], 'help.key.cancel'],
                ] as const
              ).map(([codes, k]) => (
                <div key={k} className="contents">
                  <dt className="flex gap-1">
                    {codes.map((c) => (
                      <span key={c} className="f-key !h-[1.9em] !min-w-[1.9em] !px-[0.45em] !text-[0.78rem]">
                        {arrow(c) ?? keyLabel(c)}
                      </span>
                    ))}
                  </dt>
                  <dd>{t(k)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </Modal>
  );
}

function arrow(code: string): string | null {
  return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' }[code] ?? null;
}
