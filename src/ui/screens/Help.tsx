import { useState } from 'react';
import { HEROES } from '../../content/heroes';
import { MONSTERS } from '../../content/monsters';
import { SCHOOLS, spellsOfSchool } from '../../content/spells';
import { HERO_ORDER, MonsterType } from '../../engine/types';
import { useSettings } from '../../game/settings';
import { keyLabel, t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { RuneFace, SchoolIcon } from '../components/art';
import { HeroPortrait } from '../components/HeroPortrait';
import { heroAbility, spellDesc } from '../contentText';

const TABS = ['basics', 'combat', 'heroes', 'magic', 'foes', 'controls'] as const;
type Tab = (typeof TABS)[number];

function Section({ title, body }: { title: string; body: string }) {
  return (
    <section className="mb-4">
      <h3 className="font-display mb-1 text-base text-brass-hi">{title}</h3>
      <p className="text-sm leading-relaxed text-bone/90">{body}</p>
    </section>
  );
}

const FOES: MonsterType[] = ['goblin', 'orc', 'skeleton', 'ghoul', 'hound', 'cultist', 'revenant', 'sentinel', 'hollow_king'];

export function Help({ onClose }: { onClose(): void }) {
  useLang();
  const { shapes } = useSettings();
  const [tab, setTab] = useState<Tab>('basics');
  return (
    <Modal title={t('help.title')} onClose={onClose} wide>
      <div role="tablist" aria-label={t('help.title')} className="mb-4 flex flex-wrap gap-1">
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            className={`btn h-10 min-h-10 px-3 text-sm ${tab === k ? 'btn-primary' : ''}`}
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
                <figure key={f} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-black/25 px-2.5 py-1.5">
                  <RuneFace face={f} size={30} shapes={shapes} />
                  <figcaption className="text-sm">
                    {t(`face.${f}`)}
                    <span className="block text-[11px] text-ash">
                      {f === 'blade' ? '×3 · ' + t('dice.attack') : f === 'sun' ? t('help.face.hero') : f === 'moon' ? t('help.face.foe') : t('help.face.both')}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
            <Section title={t('help.melee.title')} body={t('help.melee.body')} />
            <Section title={t('help.body.title')} body={t('help.body.body')} />
          </>
        )}
        {tab === 'heroes' && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {HERO_ORDER.map((cls) => {
              const h = HEROES[cls];
              return (
                <li key={cls} className="flex gap-3 rounded-xl border border-[var(--line)] bg-black/20 p-3">
                  <HeroPortrait cls={cls} size={56} />
                  <div className="min-w-0">
                    <p className="font-display">
                      {t(`hero.${cls}.name`)} <span className="text-sm text-ash">· {t(`hero.${cls}.class`)}</span>
                    </p>
                    <p className="nums text-[11px] text-ash">
                      {t('stat.body')} {h.body} · {t('stat.mind')} {h.mind} · {t('stat.attack')} {h.atk} · {t('stat.defence')} {h.def} ·{' '}
                      {t('stat.speed')} {t('stat.speedValue', { n: h.speed })}
                    </p>
                    <p className="mt-1 text-sm">{heroAbility(cls)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'magic' && (
          <>
            <p className="mb-3 text-sm leading-relaxed">{t('help.magic.body')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {SCHOOLS.map((sc) => (
                <section key={sc} className="rounded-xl border border-[var(--line)] bg-black/20 p-3">
                  <h3 className="font-display mb-1 flex items-center gap-2">
                    <SchoolIcon school={sc} /> {t(`school.${sc}`)}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {spellsOfSchool(sc).map((sp) => (
                      <li key={sp.id} className="text-sm">
                        <span className="font-semibold">{t(`spell.${sp.id}.name`)}</span> <span className="text-bone/80">{spellDesc(sp.id)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
        {tab === 'foes' && (
          <>
            <p className="mb-3 text-sm">{t('help.foes.body')}</p>
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] text-ash">
                <tr>
                  <th className="py-1 font-normal">{t('help.foe')}</th>
                  <th className="nums py-1 text-center font-normal">{t('stat.body')}</th>
                  <th className="nums py-1 text-center font-normal">{t('stat.attack')}</th>
                  <th className="nums py-1 text-center font-normal">{t('stat.defence')}</th>
                  <th className="nums py-1 text-center font-normal">{t('stat.mind')}</th>
                  <th className="nums py-1 text-center font-normal">{t('stat.speed')}</th>
                </tr>
              </thead>
              <tbody>
                {FOES.map((m) => {
                  const d = MONSTERS[m];
                  return (
                    <tr key={m} className="border-t border-[var(--line)]">
                      <td className="py-1.5">
                        <span className="font-semibold">{t(`monster.${m}`)}</span>
                        <span className="block text-[11px] text-ash">{t(`monster.${m}.lore`)}</span>
                      </td>
                      <td className="nums text-center">{d.body}</td>
                      <td className="nums text-center">{d.atk}</td>
                      <td className="nums text-center">{d.def}</td>
                      <td className="nums text-center">{d.mind}</td>
                      <td className="nums text-center">{d.speed}+</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {tab === 'controls' && (
          <>
            <p className="mb-3 text-sm leading-relaxed">{t('help.controls.mouse')}</p>
            <h3 className="font-display mb-2 text-base text-brass-hi">{t('help.controls.keys')}</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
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
                      <span key={c} className="kbd">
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
  return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Comma: ',', Period: '.', Equal: '+', Minus: '−' }[code] ?? null;
}
