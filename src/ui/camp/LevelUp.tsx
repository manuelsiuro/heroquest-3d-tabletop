// A level of the campaign: the moment the company reaches it, and the choice it asks of each hero (a stat
// with what it was and will be, or a talent from either path). Shown between two quests, on one screen;
// what is put off waits, and every hero's level, gains and talents can be read in their bags.
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CAMPAIGN } from '../../content/growth';
import { HEROES } from '../../content/heroes';
import { findSum } from '../../content/finds/sum';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { advised, choicesDue, nextChoice, raised } from '../../engine/growth';
import { maxMana } from '../../engine/mana';
import { heroSpeed } from '../../engine/stats';
import { HERO_ORDER, RISE_STATS, type HeroClass, type PartyHero, type RiseStat, type TalentId } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useViewport } from '../components/hooks';
import { Modal } from '../components/Modal';
import { gainName, isTalent } from '../contentText';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { StatIcon, type Stat } from '../forge/stats';
import { menuStage, useShort } from '../stage/menuStage';
import { Advised, TALENT_ICON, TalentList, TalentPage, TalentPaths } from './Talents';

const STAT_OF: Record<RiseStat, Stat> = { body: 'body', mind: 'mind', move: 'speed' };

/** A stat as the hero sets out with it. */
const statNow = (h: PartyHero, st: RiseStat): number =>
  st === 'move' ? heroSpeed(h) : HEROES[h.cls][st] + raised({ rises: h.rises }, st) + findSum(h, st) - (st === 'body' ? (h.wounds ?? 0) : 0);

const stand = (st: RiseStat, n: number) => (st === 'move' ? t('rise.tiles', { n }) : String(n));

/** "6 → 7", said as such to a screen reader. */
const Change = ({ from, to }: { from: string; to: string }) => (
  <span className="f-num inline-flex items-center gap-1.5 text-[length:var(--change,1.15rem)] leading-none whitespace-nowrap">
    <span className="text-[#a8977a]">{from}</span>
    <Icon name="forward" size={13} className="text-[#d9a35a]" />
    <span className="text-[#ffdf9a]">{to}</span>
  </span>
);

function Stats({ h, column, best, sel, onSel }: { h: PartyHero; column?: boolean; best: RiseStat; sel: RiseStat | null; onSel(st: RiseStat): void }) {
  const caster = h.schools.length > 0;
  return (
    <ul className={`grid gap-2 ${column ? '' : '[@media(max-height:520px)]:grid-cols-3'}`}>
      {RISE_STATS.map((st) => {
        const now = statNow(h, st);
        const full = raised({ rises: h.rises }, st) >= CAMPAIGN.cap[st];
        const words = full ? t('rise.most', { n: CAMPAIGN.cap[st] }) : t(st === 'mind' && caster ? 'rise.mind.caster' : `rise.${st}.desc`);
        return (
          <li key={st} className="min-w-0">
            <button
              className="f-socket f-slot is-pick h-full w-full !flex-row !items-start !justify-start !gap-3 px-3.5 py-3 text-left [@media(max-height:520px)]:!px-2.5 [@media(max-height:520px)]:!py-2"
              aria-pressed={sel === st}
              disabled={full}
              aria-label={`${t(`rise.${st}`)}, ${stand(st, now)} → ${stand(st, now + (full ? 0 : 1))}${st === best ? `, ${t('rise.advised')}` : ''}. ${words}`}
              onClick={() => onSel(st)}
            >
              <StatIcon stat={STAT_OF[st]} size={26} className="mt-0.5 shrink-0" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.98rem] leading-tight text-[#f0dcb4]">
                  {t(`rise.${st}`)}
                  {st === best && <Advised />}
                </span>
                {!full && <Change from={stand(st, now)} to={stand(st, now + 1)} />}
                {!full && st === 'mind' && caster && (
                  <span className="flex items-center gap-1.5 text-[0.8rem] text-[#9cc4ff]">
                    {t('stat.mana')} <Change from={String(maxMana(h))} to={String(maxMana(h) + 1)} />
                  </span>
                )}
                <span className="font-[family-name:var(--font-book)] text-[0.84rem] leading-snug font-normal tracking-normal text-[#cdbb98] normal-case">{words}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** What a hero is about to take, or took. */
type Gain = RiseStat | TalentId;
type Picks = Partial<Record<HeroClass, Gain>>;
/** A choice as it is made: the hero as they were, and what they gained. */
interface Taken {
  h: PartyHero;
  gain: Gain;
}

/**
 * The company's choices, all on one screen (`who`: this hero's only): the heroes side by side, one at a
 * time where there is no room. Those left undecided wait. Shows nothing once no choice is left.
 */
export function LevelUp({ campaign, who, act, onLater, onDone }: { campaign: Campaign; who?: HeroClass | readonly HeroClass[]; act: CampDo; onLater(): void; /** Every choice is made, and seen. */ onDone?(): void }) {
  useLang();
  const [taken, setTaken] = useState<Taken[] | null>(null);
  const waiting = campaign.party.filter((h) => nextChoice(h) && (!who || who.includes(h.cls)));
  const over = () => {
    setTaken(null);
    // a hero left undecided was put off; with older choices left all go on to the next
    if (waiting.some((h) => !taken?.some((x) => x.h.cls === h.cls))) onLater();
    else if (!waiting.length) onDone?.();
  };
  if (taken) return <Gains taken={taken} onClose={over} />;
  if (!waiting.length) return null;
  return (
    <Choices
      key={waiting.map((h) => `${h.cls}${choicesDue(h)[0]}`).join()}
      heroes={waiting}
      onLater={onLater}
      onTake={(picks) => {
        // (at a table of several, another player's hero is not this one's to raise)
        const made = waiting.flatMap((h) => {
          const gain = picks[h.cls];
          return gain && act({ t: 'choose', hero: h.cls, gain }).ok ? [{ h, gain }] : [];
        });
        if (!made.length) return;
        audio.play('levels');
        for (const { h } of made) menuStage.play(h.cls, 'cheer');
        setTaken(made);
      }}
    />
  );
}

/** The level on its medal, light turning behind it. */
const Crest = ({ level }: { level: number }) => (
  <span className="rise-crest" aria-hidden="true">
    <span className="f-level f-num [@media(max-height:520px)]:!size-9 [@media(max-height:520px)]:!text-[1.15rem]">{level}</span>
  </span>
);

function Choices({ heroes, onTake, onLater }: { heroes: PartyHero[]; onTake(picks: Picks): void; onLater(): void }) {
  const [picks, setPicks] = useState<Picks>({});
  const [at, setAt] = useState(heroes[0].cls);
  const oneByOne = useViewport((w) => w < 1000) || heroes.length === 1;
  const short = useShort();
  // the sound of the level comes with the screen, once
  useEffect(() => audio.play('levelUp'), []);
  const level = Math.max(...heroes.map((h) => h.level ?? 1));
  const chosen = heroes.filter((h) => picks[h.cls]);
  const next = oneByOne && picks[at] ? heroes.find((h) => !picks[h.cls]) : undefined;
  const pick = (cls: HeroClass, gain: Gain) => setPicks((p) => ({ ...p, [cls]: gain }));
  const single = heroes.length === 1 ? picks[at] : undefined;
  const undecided = t('rise.undecidedWait', { n: CAMPAIGN.waits });
  const tabs = heroes.length > 1 && oneByOne && (
    <div role="tablist" aria-label={t('campaign.party')} aria-orientation={short ? 'vertical' : 'horizontal'} className={short ? 'sticky top-0 flex shrink-0 flex-col self-start' : 'flex justify-around'}>
      {heroes.map(({ cls }) => (
        <button key={cls} role="tab" id={`rise-tab-${cls}`} aria-controls="rise-hero" aria-selected={cls === at} className="f-tab relative min-h-11 min-w-11" aria-label={`${t(`hero.${cls}.name`)}, ${picks[cls] ? gainWords(picks[cls]) : t('rise.undecided')}`} onClick={() => setAt(cls)}>
          <FramedPortrait cls={cls} size={short ? 40 : 46} hot={cls === at} />
          {!short && t(`hero.${cls}.name`)}
          {picks[cls] && <Icon name="check" size={16} className="absolute top-0 right-0 rounded-full bg-[#14100d] p-0.5 text-[#ffcf7a] shadow-[0_0_0_1px_#b8862a]" />}
        </button>
      ))}
    </div>
  );
  return (
    <Modal
      title={t(oneByOne ? 'rise.title' : 'rise.gained', { n: level })}
      kicker={heroes.length === 1 ? t('rise.kicker', { hero: t(`hero.${at}.name`) }) : t('rise.company')}
      crest={<Crest level={level} />}
      wide={oneByOne ? short : 'full'}
      onClose={onLater}
      top={!short && tabs}
      footer={
        <>
          {!oneByOne && <p className="mr-auto max-w-[30rem] self-center text-[0.84rem] leading-snug text-[#cdbb98] italic">{undecided}</p>}
          <button className="f-btn whitespace-nowrap max-sm:flex-auto max-sm:!px-2 max-sm:!text-[0.82rem]" onClick={onLater}>
            {t('grow.later')}
          </button>
          {chosen.length < heroes.length && heroes.length > 1 && (
            <button className="f-btn max-sm:flex-auto max-sm:!px-2 max-sm:!text-[0.82rem]" onClick={() => setPicks((p) => ({ ...Object.fromEntries(heroes.map((h) => [h.cls, advised(h)])), ...p }))}>
              {t('rise.advice')}
            </button>
          )}
          {next ? (
            <button className="f-btn f-btn-ember min-w-[9.5rem] max-sm:w-full" onClick={() => setAt(next.cls)}>
              {t('rise.next', { hero: t(`hero.${next.cls}.name`) })}
            </button>
          ) : (
            <button className={`f-btn ${chosen.length ? 'f-btn-ember' : ''} min-w-[9.5rem] ${heroes.length > 1 ? 'max-sm:w-full' : 'max-sm:flex-1'}`} disabled={!chosen.length} onClick={() => onTake(picks)}>
              {single ? t(isTalent(single) ? 'talents.learn' : 'rise.take', { talent: gainWords(single), gain: gainWords(single) }) : chosen.length ? t('rise.takeAll', { n: chosen.length }) : t('rise.choose')}
            </button>
          )}
        </>
      }
    >
      {oneByOne ? (
        <div className={short && tabs ? 'flex gap-3' : ''}>
          {short && tabs}
          <div key={at} id="rise-hero" role={tabs ? 'tabpanel' : undefined} aria-labelledby={tabs ? `rise-tab-${at}` : undefined} className="min-w-0 flex-1">
            <HeroChoice h={heroes.find((h) => h.cls === at)!} sel={picks[at] ?? null} onSel={(g) => pick(at, g)} />
            <p className="mt-3 text-[0.84rem] leading-snug text-[#cdbb98] italic">{undecided}</p>
          </div>
        </div>
      ) : (
        <ul className="grid gap-3" style={{ gridTemplateColumns: `repeat(${heroes.length}, minmax(0, 1fr))` }}>
          {heroes.map((h) => (
            <li key={h.cls} className={`f-socket min-w-0 px-3.5 py-3 ${picks[h.cls] ? 'is-chosen' : ''}`}>
              <h3 className="mb-1.5 flex items-center gap-2.5">
                <FramedPortrait cls={h.cls} size={42} hot={Boolean(picks[h.cls])} />
                <span className="min-w-0">
                  <span className="f-title block text-[1rem] leading-tight">{t(`hero.${h.cls}.name`)}</span>
                  <span className="block text-[0.8rem] text-[#a8977a]">{t(`hero.${h.cls}.class`)}</span>
                </span>
              </h3>
              <HeroChoice h={h} column sel={picks[h.cls] ?? null} onSel={(g) => pick(h.cls, g)} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** One hero's choice. `column`: beside the others'. */
function HeroChoice({ h, column, sel, onSel }: { h: PartyHero; column?: boolean; sel: Gain | null; onSel(g: Gain): void }) {
  const choice = nextChoice(h)!;
  const more = choicesDue(h).length - 1;
  const best = advised(h);
  const talent = choice.kind === 'talent';
  return (
    <>
      {(!column || more > 0) && (
        <p className={`mb-2.5 text-[0.95rem] leading-snug text-[#e8d6b2] ${more > 0 ? '' : '[@media(max-height:520px)]:hidden'}`}>
          {!column && (talent ? t('rise.talent') : t('rise.stat', { hero: t(`hero.${h.cls}.name`) }))}
          {more > 0 && <span className="text-[#cdbb98] italic"> {t('rise.left', { n: more })}.</span>}
        </p>
      )}
      {talent ? <TalentPaths h={{ cls: h.cls, level: h.level, talents: h.talents }} choosing column={column} best={best as TalentId} sel={sel as TalentId | null} onSel={onSel} /> : <Stats h={h} column={column} best={best as RiseStat} sel={sel as RiseStat | null} onSel={onSel} />}
    </>
  );
}

/** "+1 Body", or the talent's name. */
const gainWords = (g: Gain) => (isTalent(g) ? gainName(g) : `+1 ${t(`rise.${g}`)}`);

/** The reward itself: what each hero has gained, lit one after the other. */
function Gains({ taken, onClose }: { taken: Taken[]; onClose(): void }) {
  const level = Math.max(...taken.map(({ h }) => h.level ?? 1));
  return (
    <Modal
      title={taken.length === HERO_ORDER.length ? t('rise.company') : t('rise.stronger', { n: taken.length, hero: t(`hero.${taken[0].h.cls}.name`) })}
      kicker={t('xp.level', { n: level })}
      crest={<Crest level={level} />}
      onClose={onClose}
      wide={taken.length > 2}
      footer={
        <button className="f-btn f-btn-ember min-w-[9.5rem]" onClick={onClose} data-autofocus>
          {t('menu.continue')}
        </button>
      }
    >
      <ul className={`flex flex-wrap justify-center gap-3 ${taken.length > 2 ? 'max-sm:grid max-sm:grid-cols-2' : ''}`}>
        {taken.map(({ h, gain }, i) => (
          <li key={h.cls} className={`rise-gain f-socket flex min-w-0 max-sm:[--change:1rem] ${taken.length > 2 ? 'max-sm:!px-1.5' : ''} flex-col items-center gap-2 px-3 py-4 text-center sm:w-[11.5rem] [@media(max-height:520px)]:w-[9.5rem] [@media(max-height:520px)]:!py-2`} style={{ '--i': i } as CSSProperties}>
            <FramedPortrait cls={h.cls} size={64} hot />
            <span className="f-title text-[0.98rem] leading-tight">{t(`hero.${h.cls}.name`)}</span>
            {isTalent(gain) ? (
              <>
                <Icon name={TALENT_ICON[gain]} size={26} className="text-[#ffcf7a]" />
                <span className="font-display text-[0.95rem] leading-tight font-bold text-[#ffdf9a]">{gainName(gain)}</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-[0.92rem] text-[#e8d6b2]">
                  <StatIcon stat={STAT_OF[gain]} size={20} /> {t(`rise.${gain}`)}
                </span>
                <Change from={stand(gain, statNow(h, gain))} to={stand(gain, statNow(h, gain) + 1)} />
              </>
            )}
            <span className="text-[0.82rem] leading-snug text-[#cdbb98] italic max-sm:hidden [@media(max-height:520px)]:hidden">{t(`talents.words.${h.cls}`)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** A hero's level in their bags: what the levels gave, the talents learnt, and the way to the rest (and to a choice that waits). */
export function HeroLevel({ h, camp }: { h: PartyHero; /** Nothing: in a quest, the choices wait for the camp. */ camp?: { campaign: Campaign; act: CampDo } }) {
  const [page, setPage] = useState<'talents' | 'choose' | null>(null);
  const close = () => setPage(null);
  const { level = 1, talents = [] } = h;
  const due = choicesDue(h).length;
  const gains = RISE_STATS.map((st) => [raised({ rises: h.rises }, st), st] as const).filter(([n]) => n);
  return (
    <section className="f-socket mb-4 flex flex-col gap-2 px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <Icon name="crown" size={20} className="text-[#e8c27a]" />
        <h3 className="font-display text-[0.95rem] font-bold text-[#e8d6b2]">{t('xp.level', { n: level })}</h3>
        <button className="f-btn ml-auto !min-h-11 !px-3 !text-[0.8rem]" onClick={() => setPage('talents')}>
          {t('talents.page')}
        </button>
      </div>
      {due > 0 && camp && (
        <button className="f-btn f-btn-ember !min-h-11 !px-3 !text-[0.84rem]" onClick={() => setPage('choose')}>
          {t('campaign.choices', { n: due })}
        </button>
      )}
      {gains.length > 0 && <p className="text-[0.82rem] text-[#cdbb98]">{t('rise.levels', { gains: gains.map(([n, st]) => `+${n} ${t(`rise.${st}`)}`).join(', ') })}</p>}
      {talents.length > 0 && <TalentList talents={talents} />}
      {page &&
        createPortal(
          camp && page === 'choose' ? (
            <LevelUp
              campaign={camp.campaign}
              who={h.cls}
              act={camp.act}
              onDone={close}
              onLater={close}
            />
          ) : (
            <TalentPage h={h} onClose={close} />
          ),
          document.body,
        )}
    </section>
  );
}
