import { CSSProperties, useState } from 'react';
import { HEROES } from '../../content/heroes';
import { SCHOOLS, spellsOfSchool } from '../../content/spells';
import { Campaign, newCampaign } from '../../engine/campaign';
import type { RegionId } from '../../content/world/region';
import { Difficulty, HERO_ORDER, HeroClass, School } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { DifficultyButton } from '../camp/DifficultyButton';
import { SchoolIcon, schoolColor } from '../components/art';
import { inFieldOrDialog, useWindowKeys } from '../components/hooks';
import { heroAbility, spellDesc } from '../contentText';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { SpellArt } from '../forge/spellArt';
import { ManaCost } from '../hud/Mana';
import { ScreenHeader, StatSocket } from '../forge/screen';
import { landName } from '../lands';
import { heroBaseStats } from '../forge/stats';
import { useMenuStage, useShort } from '../stage/menuStage';

/** The heroes who know magic: two, as `party.casters` names them. */
const CASTERS = HERO_ORDER.filter((c) => HEROES[c].schools > 0);

/** The company stands on plinths in the vault; one hero at a time is in the light. */
export function PartySetup({ region, onBack, onBegin }: { region: RegionId; onBack(): void; onBegin(c: Campaign): void }) {
  useLang();
  const [focus, setFocus] = useState<HeroClass>('sellsword');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [schools, setSchools] = useState<Record<HeroClass, School[]>>(() => ({
    sellsword: [],
    runesmith: [],
    ranger: HEROES.ranger.defaultSchools.slice(),
    arcanist: HEROES.arcanist.defaultSchools.slice(),
  }));
  const tall = useMenuStage('company', { hero: focus, land: region, wide: [-0.2, 0], tall: [0, -0.24] });

  // a phone on its side: the hero on the left of the sheet, the start on its right
  const short = useShort() && !tall;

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
  const missing = (c: HeroClass) => schools[c].length !== HEROES[c].schools;
  const ready = HERO_ORDER.every((c) => !missing(c));
  const pick = (c: HeroClass) => {
    if (c === focus) return;
    audio.play('click');
    setFocus(c);
  };
  const step = (d: number) => pick(HERO_ORDER[(HERO_ORDER.indexOf(focus) + d + HERO_ORDER.length) % HERO_ORDER.length]);

  useWindowKeys((e) => {
    if (inFieldOrDialog(e)) return;
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });

  const h = HEROES[focus];
  const tabs = (
    <nav className="pointer-events-auto flex justify-center gap-2 sm:gap-4" role="tablist" aria-label={t('party.title')}>
      {HERO_ORDER.map((c) => (
        <button key={c} role="tab" aria-selected={c === focus} className="f-tab relative" onClick={() => pick(c)}>
          <FramedPortrait cls={c} size={tall ? 54 : short ? 46 : 62} hot={c === focus} dim={c !== focus} />
          <span className={short ? 'sr-only' : 'max-w-[4.875rem] truncate'}>{t(`hero.${c}.name`)}</span>
          {missing(c) && <span className="absolute top-0 right-0 h-2.5 w-2.5 rotate-45 bg-[#ffb05a] shadow-[0_0_8px_#ff7a2a]" aria-label={t('party.schools')} />}
        </button>
      ))}
    </nav>
  );

  const begin = (
    <button
      className="f-btn f-btn-ember w-full !min-h-[3.25rem] text-[1.02rem] [@media(max-height:520px)]:!px-2 [@media(max-height:520px)]:!text-[0.86rem]"
      disabled={!ready}
      onClick={() => {
        audio.play('select');
        onBegin(newCampaign(schools, difficulty, region));
      }}
    >
      {t('party.begin')}
    </button>
  );

  const sheet = (
    <section key={focus} className={`f-panel anim-rise pointer-events-auto flex min-h-0 [--fw:20px] ${short ? 'h-full' : 'flex-col'}`} aria-live="polite">
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 [@media(max-height:520px)]:gap-2 pb-3 sm:px-6 sm:pt-7 [@media(max-height:520px)]:pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="f-kicker">{t(`hero.${focus}.class`)}</p>
            <h2 className="f-title text-[1.7rem] leading-tight [@media(max-height:520px)]:text-[1.35rem]" style={{ color: `color-mix(in srgb, ${h.color} 45%, #f6e4c0)` }}>
              {t(`hero.${focus}.name`)}
            </h2>
          </div>
          {/* a phone on its side: the portraits are enough */}
          <div className="flex gap-1.5 pt-1 [@media(max-height:520px)]:hidden">
            <button className="f-ghost h-10 w-10" onClick={() => step(-1)} aria-label={t('party.prev')}>
              <Icon name="back" size={18} />
            </button>
            <button className="f-ghost h-10 w-10" onClick={() => step(1)} aria-label={t('party.next')}>
              <Icon name="forward" size={18} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {heroBaseStats(h).map(([k, v]) => (
            <StatSocket key={k} stat={k} label={t(`stat.abbr.${k}`)} value={k === 'speed' ? `${v}+` : v} title={t(`stat.${k}`)} />
          ))}
        </div>
        {/* phones: the choice to make comes before the words, or it would be out of sight */}
        <p className="text-[0.98rem] leading-snug text-[#e3d3b4] max-sm:order-2">{heroAbility(focus)}</p>
        {h.schools > 0 && (
          <SchoolChoice cls={focus} chosen={schools[focus]} onToggle={(school) => toggle(focus, school)} />
        )}
        {h.schools === 0 && (
          <p className="flex items-start gap-2 text-[0.88rem] leading-snug text-[#cdbb98] max-sm:order-3">
            <Icon name="book" size={15} className="mt-0.5 shrink-0" />
            <span>{t('party.casters', { a: t(`hero.${CASTERS[0]}.name`), b: t(`hero.${CASTERS[1]}.name`) })}</span>
          </p>
        )}
      </div>
      <div className={`flex flex-col gap-2 ${short ? 'w-[38%] shrink-0 justify-between py-4 pr-5' : 'px-5 pt-1.5 pb-5 sm:px-6'}`}>
        <DifficultyButton value={difficulty} note={t('party.difficultyLater')} easiest={null} onPick={setDifficulty} />
        {begin}
      </div>
    </section>
  );

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 top-0 h-36 rotate-180" />
        <div className="f-wash-b absolute inset-x-0 bottom-0 h-[70%]" />
        <div className="relative px-4">
          <ScreenHeader kicker={landName(region)} title={t('party.title')} onBack={onBack} />
        </div>
        <div className="flex-1" />
        <div className="relative flex max-h-[68%] flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
          {tabs}
          {sheet}
        </div>
      </div>
    );

  return (
    <div className="forge-ui pointer-events-none relative h-full w-full">
      <div className="f-wash-b absolute inset-x-0 top-0 h-36 rotate-180" />
      <div className="f-wash-r absolute inset-y-0 right-0 w-[48%]" />
      <div className="absolute top-0 left-0 px-6">
        <ScreenHeader kicker={landName(region)} title={t('party.title')} onBack={onBack} />
        <p className="mt-2 max-w-md text-[0.98rem] text-[#cdbb98] [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:hidden">{t(region === 'vale' ? 'party.intro' : 'party.intro.open')}</p>
      </div>
      <div className={`absolute bottom-0 left-0 ${short ? 'w-[38%] px-2' : 'w-[58%] px-6'}`} style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
        {tabs}
      </div>
      <div className={`absolute top-0 right-0 bottom-0 flex flex-col justify-center ${short ? 'w-[62%] pr-3' : 'w-[min(27.5rem,40%)] pr-5'}`} style={{ paddingTop: `calc(var(--safe-top) + ${short ? 10 : 18}px)`, paddingBottom: `calc(var(--safe-bottom) + ${short ? 10 : 18}px)` }}>
        {sheet}
      </div>
    </div>
  );
}

function SchoolChoice({ cls, chosen, onToggle }: { cls: HeroClass; chosen: School[]; onToggle(s: School): void }) {
  /** The school whose spells are told: the last one touched. */
  const [shown, setShown] = useState<School>(chosen[0] ?? SCHOOLS[0]);
  return (
    <fieldset>
      <legend className="f-kicker mb-2">{t(HEROES[cls].schools === 1 ? 'party.pickOne' : 'party.pickTwo')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {SCHOOLS.map((s) => {
          const on = chosen.includes(s);
          return (
            <button
              key={s}
              className="f-choice flex min-h-[4rem] flex-col items-start gap-0.5 px-3 py-2"
              style={{ '--c': schoolColor(s) } as CSSProperties}
              aria-pressed={on}
              onClick={() => {
                setShown(s);
                onToggle(s);
              }}
            >
              <span className="flex items-center gap-1.5 font-display text-[0.92rem] font-bold tracking-wide">
                <SchoolIcon school={s} size={16} /> {t(`school.${s}`)}
                {on && <Icon name="check" size={14} className="text-[#ffcf8a]" />}
              </span>
              <span className="text-[0.8rem] leading-tight opacity-80">{t(`school.${s}.desc`)}</span>
              <span className="mt-1 flex items-center gap-0.5 [@media(max-height:520px)]:hidden" aria-hidden="true">
                {spellsOfSchool(s).map((sp) => (
                  <SpellArt key={sp.id} id={sp.id} size={22} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-2.5" aria-live="polite">
        <p className="f-kicker mb-1.5 flex items-center gap-1.5 !text-[0.66rem]">
          <SchoolIcon school={shown} size={13} /> {t('party.spellsOf', { school: t(`school.${shown}`) })}
        </p>
        <ul className="flex flex-col gap-2">
          {spellsOfSchool(shown).map((sp) => (
            <li key={sp.id} className="flex items-start gap-2.5">
              <SpellArt id={sp.id} size={34} />
              <span className="min-w-0 text-[0.82rem] leading-snug text-[#cdbb98]">
                <span className="flex items-center gap-2 font-display font-bold text-[#f0dcb4]">
                  {t(`spell.${sp.id}.name`)} <ManaCost n={sp.mana} />
                </span>
                {spellDesc(sp.id)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-2.5 text-[0.82rem] leading-snug text-[#cdbb98] italic">{t('party.schoolsLater', { trader: t('trader.scribe.name') })}</p>
    </fieldset>
  );
}
