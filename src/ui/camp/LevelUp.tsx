// A level of the campaign: the moment a hero reaches it, and the one choice it asks for (a stat with
// what it was and will be, or a talent from either path). Shown between two quests, one hero at a time;
// what is put off waits, and every hero's level, gains and talents can be read here and in their bags.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CAMPAIGN } from '../../content/growth';
import { HEROES } from '../../content/heroes';
import { findSum } from '../../content/finds/sum';
import { choose, learners, type Campaign } from '../../engine/campaign';
import { choicesDue, nextChoice, raised } from '../../engine/growth';
import { maxMana } from '../../engine/mana';
import { heroSpeed } from '../../engine/stats';
import { RISE_STATS, type HeroClass, type PartyHero, type RiseStat, type TalentId } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { gainName, isTalent } from '../contentText';
import { Icon } from '../forge/icons';
import { StatIcon, type Stat } from '../forge/stats';
import { menuStage } from '../stage/menuStage';
import { HeroWords, TalentList, TalentPage, TalentPaths } from './Talents';

const STAT_OF: Record<RiseStat, Stat> = { body: 'body', mind: 'mind', move: 'speed' };

/** A stat as the hero sets out with it. */
const statNow = (h: PartyHero, st: RiseStat): number =>
  st === 'move' ? heroSpeed(h) : HEROES[h.cls][st] + raised({ rises: h.rises }, st) + findSum(h, st) - (st === 'body' ? (h.wounds ?? 0) : 0);

const stand = (st: RiseStat, n: number) => (st === 'move' ? t('rise.tiles', { n }) : String(n));

/** "6 → 7", said as such to a screen reader. */
const Change = ({ from, to }: { from: string; to: string }) => (
  <span className="f-num inline-flex items-center gap-1.5 text-[1.15rem] leading-none">
    <span className="text-[#a8977a]">{from}</span>
    <Icon name="forward" size={13} className="text-[#d9a35a]" />
    <span className="text-[#ffdf9a]">{to}</span>
  </span>
);

function Stats({ h, sel, onSel }: { h: PartyHero; sel: RiseStat | null; onSel(st: RiseStat): void }) {
  const caster = h.schools.length > 0;
  return (
    <ul className="grid gap-2 sm:grid-cols-3 [@media(max-height:520px)]:grid-cols-3">
      {RISE_STATS.map((st) => {
        const now = statNow(h, st);
        const full = raised({ rises: h.rises }, st) >= CAMPAIGN.cap[st];
        const words = full ? t('rise.most', { n: CAMPAIGN.cap[st] }) : t(st === 'mind' && caster ? 'rise.mind.caster' : `rise.${st}.desc`);
        return (
          <li key={st} className="min-w-0">
            <button
              className="f-socket f-slot h-full w-full !flex-row !items-start !justify-start !gap-3 px-3.5 py-3 text-left [@media(max-height:520px)]:!px-2.5 [@media(max-height:520px)]:!py-2"
              aria-pressed={sel === st}
              disabled={full}
              aria-label={`${t(`rise.${st}`)}, ${stand(st, now)} → ${stand(st, now + (full ? 0 : 1))}. ${words}`}
              onClick={() => onSel(st)}
              data-autofocus={st === 'body' ? true : undefined}
            >
              <StatIcon stat={STAT_OF[st]} size={26} className="mt-0.5 shrink-0" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-[0.98rem] leading-tight text-[#f0dcb4]">{t(`rise.${st}`)}</span>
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

/** `who`: this hero's choices only (else each hero's in turn). Shows nothing once none is left. */
export function LevelUp({ campaign, who, onChange, onLater }: { campaign: Campaign; who?: HeroClass; onChange(c: Campaign): void; onLater(): void }) {
  useLang();
  const cls = who ?? learners(campaign)[0];
  const h = campaign.party.find((p) => p.cls === cls);
  const choice = h && nextChoice(h);
  if (!choice) return null;
  return (
    <Moment
      key={`${cls}${choice.level}`}
      h={h}
      choice={choice}
      others={who ? [] : learners(campaign)}
      onLater={onLater}
      onPick={(gain) => {
        audio.play('raise');
        menuStage.play(cls, 'cheer');
        onChange(choose(campaign, cls, gain));
      }}
    />
  );
}

function Moment({ h, choice, others, onPick, onLater }: { h: PartyHero; choice: NonNullable<ReturnType<typeof nextChoice>>; /** Heroes with a choice to make, this one among them. */ others: HeroClass[]; onPick(gain: RiseStat | TalentId): void; onLater(): void }) {
  const [sel, setSel] = useState<RiseStat | TalentId | null>(null);
  const hero = t(`hero.${h.cls}.name`);
  const ready = sel !== null && choice.options.some((o) => o === sel);
  const after = choicesDue(h).length - 1;
  const talent = choice.kind === 'talent';
  return (
    <Modal
      title={t('rise.title', { n: choice.level })}
      kicker={t('rise.kicker', { hero })}
      wide={!talent}
      onClose={onLater}
      footer={
        <>
          <button className="f-btn" onClick={onLater}>
            {t('grow.later')}
          </button>
          <button className={`f-btn ${ready ? 'f-btn-ember' : ''} min-w-[9.5rem] max-sm:flex-1`} disabled={!ready} onClick={() => sel && onPick(sel)}>
            {!ready ? t('rise.choose') : isTalent(sel) ? t('talents.learn', { talent: gainName(sel) }) : t('rise.take', { gain: `+1 ${t(`rise.${sel}`)}` })}
          </button>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-3 [@media(max-height:520px)]:hidden">
        <span className="f-level f-num" aria-hidden="true">
          {choice.level}
        </span>
        <div className="min-w-0 flex-1">
          <HeroWords cls={h.cls} />
        </div>
      </div>
      <p className="mb-2.5 text-[0.95rem] leading-snug text-[#e8d6b2]">
        {talent ? t('rise.talent') : t('rise.stat', { hero })}
        {after > 0 && <span className="text-[#cdbb98] italic"> {t('rise.left', { n: after })}.</span>}
      </p>
      {talent ? <TalentPaths h={{ cls: h.cls, level: h.level, talents: h.talents }} choosing sel={sel as TalentId | null} onSel={setSel} /> : <Stats h={h} sel={sel as RiseStat | null} onSel={setSel} />}
      <p className="mt-3 text-[0.8rem] leading-snug text-[#a08f74]">{t('rise.wait', { n: CAMPAIGN.waits, hero })}</p>
      {others.length > 1 && (
        <p className="mt-3 text-center text-[0.8rem] text-[#a08f74]">
          {t('rise.who', { heroes: others.map((c) => t(`hero.${c}.name`)).join(', ') })}
        </p>
      )}
    </Modal>
  );
}

/** A hero's level in their bags: what the levels gave, the talents learnt, and the way to the rest (and to a choice that waits). */
export function HeroLevel({ h, camp }: { h: PartyHero; /** Nothing: in a quest, the choices wait for the camp. */ camp?: { campaign: Campaign; onChange(c: Campaign): void } }) {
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
              onChange={(c) => {
                camp.onChange(c);
                // the last one made: another hero's bags do not open on theirs
                if (!learners(c).includes(h.cls)) close();
              }}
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
