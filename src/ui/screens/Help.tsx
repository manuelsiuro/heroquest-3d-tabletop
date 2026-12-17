import { useState } from 'react';
import { HEROES } from '../../content/heroes';
import { CRIT_BONUS, DROP_CHANCE, LOOT } from '../../content/loot';
import { MONSTERS } from '../../content/monsters';
import { SCHOOLS, spellsOfSchool } from '../../content/spells';
import { CACHE_GOLD, CARDS } from '../../content/treasure';
import { BELT_ITEMS, HERO_ORDER, MonsterType } from '../../engine/types';
import { useSettings } from '../../game/settings';
import { keyLabel, t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { RuneFace, SchoolIcon } from '../components/art';
import { StatIcon } from '../forge/stats';
import { FramedPortrait } from '../forge/parts';
import { ItemArt } from '../forge/itemArt';
import { beltRule, heroAbility, spellDesc } from '../contentText';

const TABS = ['basics', 'combat', 'heroes', 'magic', 'loot', 'foes', 'controls'] as const;
type Tab = (typeof TABS)[number];

function Section({ title, body }: { title: string; body: string }) {
  return (
    <section className="mb-4">
      <h3 className="f-title mb-1 text-[1.02rem]">{title}</h3>
      <p className="text-[0.95rem] leading-relaxed text-[#e3d3b4]">{body}</p>
    </section>
  );
}

const FOES: MonsterType[] = ['goblin', 'orc', 'skeleton', 'ghoul', 'hound', 'cultist', 'revenant', 'sentinel', 'hollow_king'];

export function Help({ onClose }: { onClose(): void }) {
  const lang = useLang();
  // French sets a narrow no-break space before %
  const pct = (p: number) => `${Math.round(p * 100)}${lang === 'fr' ? '\u202f' : ''}%`;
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
            <ul className="mb-5 grid gap-2.5 sm:grid-cols-3">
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
                  return (
                    <tr key={m} className="border-t border-[rgba(200,160,110,0.14)]">
                      <td className="py-1.5">
                        <span className="font-bold text-[#f0dcb4]">{t(`monster.${m}`)}</span>
                        <span className="block text-[0.75rem] text-[#a8977a]">{t(`monster.${m}.lore`)}</span>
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
