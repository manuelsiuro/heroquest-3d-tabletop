import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { HEROES } from '../../content/heroes';
import { SCHOOLS, spellsOfSchool } from '../../content/spells';
import { Campaign, newCampaign } from '../../engine/campaign';
import { HERO_ORDER, HeroClass, School } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { HeroPortrait } from '../components/HeroPortrait';
import { heroAbility, spellDesc } from '../contentText';

export function PartySetup({ onBack, onBegin }: { onBack(): void; onBegin(c: Campaign): void }) {
  useLang();
  const [schools, setSchools] = useState<Record<HeroClass, School[]>>(() => ({
    sellsword: [],
    runesmith: [],
    ranger: HEROES.ranger.defaultSchools.slice(),
    arcanist: HEROES.arcanist.defaultSchools.slice(),
  }));

  const toggle = (cls: HeroClass, s: School) => {
    audio.play('click');
    setSchools((prev) => {
      const max = HEROES[cls].schools;
      const cur = prev[cls];
      let next: School[];
      if (cur.includes(s)) next = cur.filter((x) => x !== s);
      else if (max === 1) next = [s];
      else next = [...cur, s].slice(-max);
      return { ...prev, [cls]: next };
    });
  };
  const ready = HERO_ORDER.every((c) => schools[c].length === HEROES[c].schools);

  return (
    <div className="scroll-y h-full w-full bg-[radial-gradient(ellipse_at_top,#2a1a10_0%,#0b0a09_60%)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-8" style={{ paddingTop: 'calc(var(--safe-top) + 20px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}>
        <header className="flex items-center gap-3">
          <button className="btn btn-ghost btn-icon" onClick={onBack} aria-label={t('menu.back')}>
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="font-display text-3xl text-brass-hi">{t('party.title')}</h1>
            <p className="max-w-2xl text-sm text-ash">{t('party.intro')}</p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {HERO_ORDER.map((cls, i) => {
            const h = HEROES[cls];
            return (
              <article key={cls} className="panel panel-inlay anim-rise flex flex-col gap-3 p-4" style={{ animationDelay: `${i * 0.06}s` }}>
                <div className="flex items-center gap-3">
                  <HeroPortrait cls={cls} size={72} />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl" style={{ color: `color-mix(in srgb, ${h.color} 60%, #fff4e0)` }}>
                      {t(`hero.${cls}.name`)}
                    </h2>
                    <p className="text-sm text-ash">{t(`hero.${cls}.class`)}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-5 gap-1 text-center text-[11px]">
                  {(
                    [
                      ['stat.body', h.body],
                      ['stat.mind', h.mind],
                      ['stat.attack', h.atk],
                      ['stat.defence', h.def],
                      ['stat.speed', `${h.speed}+`],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-[var(--line)] bg-black/25 px-1 py-1.5">
                      <dt className="truncate text-ash" title={t(k)}>
                        {t(k.replace('stat.', 'stat.abbr.'))}
                      </dt>
                      <dd className="nums text-base text-bone">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm leading-snug text-bone/90">{heroAbility(cls)}</p>
                {h.schools > 0 && (
                  <fieldset className="mt-auto">
                    <legend className="mb-1.5 text-xs font-semibold tracking-wide text-brass uppercase">
                      {t(h.schools === 1 ? 'party.pickOne' : 'party.pickTwo')}
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {SCHOOLS.map((s) => {
                        const on = schools[cls].includes(s);
                        return (
                          <button
                            key={s}
                            className="btn h-auto min-h-11 flex-col items-start gap-0.5 px-2.5 py-2 text-left"
                            style={on ? { borderColor: schoolColor(s), boxShadow: `0 0 14px ${schoolColor(s)}55, inset 0 0 0 1px ${schoolColor(s)}` } : undefined}
                            aria-pressed={on}
                            onClick={() => toggle(cls, s)}
                            title={spellsOfSchool(s).map((sp) => `${t(`spell.${sp.id}.name`)}: ${spellDesc(sp.id)}`).join('\n')}
                          >
                            <span className="flex items-center gap-1.5 text-sm">
                              <SchoolIcon school={s} size={16} /> {t(`school.${s}`)}
                              {on && <Check size={14} className="text-moss" aria-hidden="true" />}
                            </span>
                            <span className="text-[11px] font-normal whitespace-normal text-ash">{t(`school.${s}.desc`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </article>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            className="btn btn-primary font-display h-14 px-8 text-lg"
            disabled={!ready}
            onClick={() => {
              audio.play('select');
              onBegin(newCampaign(schools));
            }}
          >
            {t('party.begin')}
          </button>
        </div>
      </div>
    </div>
  );
}
