// The finds a quest brought: the notable ones come one after another, each on a card with who has it and
// what can be done with it; the others wait in a short list, and open the same card.
import { useEffect, useState, type CSSProperties } from 'react';
import type { FindId } from '../../../content/finds/finds';
import { GRADE_COLOR, gradeOf, greatest, notable } from '../../../content/finds/grades';
import { isAwake } from '../../../content/finds/sum';
import type { CampDo } from '../../../engine/camp/step';
import { holdersOf, type Campaign } from '../../../engine/campaign';
import { isRune } from '../../../engine/finds/carry';
import { HERO_ORDER, type PartyHero } from '../../../engine/types';
import { audio } from '../../../game/audio';
import { t } from '../../../i18n';
import { campActions } from '../../finds/campActions';
import { FindLines } from '../../finds/FindLines';
import { FindArt } from '../../forge/itemArt';
import { FramedPortrait } from '../../forge/parts';
import { findRows } from '../../hud/Finds';

/** Seconds between two notable finds; the first waits for the title. */
const APART = 0.3;
const FIRST = 0.5;

interface Company {
  campaign: Campaign;
  before: readonly PartyHero[];
  act: CampDo;
}

/** Who has a find now, and what the camp's rules let the company do with it. */
function Holder({ id, campaign, before, act }: { id: FindId } & Company) {
  const { party } = campaign;
  const on = campActions(act);
  if (isRune(id)) {
    const bearing = party.filter((h) => h.finds.worn.rune !== id);
    return (
      <>
        <p className="text-[0.8rem] text-[#e8c27a]">{t('result.rune')}</p>
        <div className="flex flex-wrap gap-1.5">
          {bearing.map(({ cls }) => {
            const label = t('result.runeFor', { hero: t(`hero.${cls}.name`) });
            return (
              <button key={cls} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm transition hover:brightness-125" aria-label={label} title={label} onClick={() => on.wear(cls, id)}>
                <FramedPortrait cls={cls} size={36} />
              </button>
            );
          })}
        </div>
      </>
    );
  }
  const cls = holdersOf(party, id, before)[0];
  const h = party.find((p) => p.cls === cls);
  if (!h) return null;
  const row = findRows({ h, party, others: HERO_ORDER.filter((c) => c !== cls), free: true, on }, undefined, 'find.wearNow').find((r) => r.id === id);
  if (!row) return null;
  return (
    <>
      <p className="flex items-center gap-1.5 text-[0.8rem] text-[#e8c27a]">
        <FramedPortrait cls={h.cls} size={28} />
        {t(row.group === 'worn' ? 'result.worn' : 'result.carried', { hero: t(`hero.${h.cls}.name`) })}
      </p>
      {row.why && <p className="text-[0.76rem] text-[#d98a5a] italic">{row.why}</p>}
      <div className="flex flex-wrap gap-1.5">{row.actions}</div>
    </>
  );
}

function Card({ id, prize, delay, company }: { id: FindId; prize: boolean; delay?: number; company: Company }) {
  const { party } = company.campaign;
  // compared for the hero who carries it; nothing to compare once it is worn
  const cls = holdersOf(party, id, company.before)[0];
  const h = party.find((p) => p.cls === cls);
  const loose = h && !isRune(id) && !Object.values(h.finds.worn).includes(id);
  const lands = delay !== undefined;
  return (
    <article className={`f-socket flex w-full items-start gap-3 px-3 py-3 text-left ${lands ? 'find-lands' : ''}`} style={{ '--grade': GRADE_COLOR[gradeOf(id)], animationDelay: lands ? `${delay}s` : undefined } as CSSProperties}>
      <FindArt id={id} size={72} awake={party.some((p) => isAwake(p, id))} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        {prize && <p className="f-kicker !text-[0.66rem]">{t('result.prize')}</p>}
        <h3 className="font-display text-[1rem] leading-tight font-bold text-[#f0dcb4]">{t(`item.${id}.name`)}</h3>
        <FindLines id={id} h={loose ? h : undefined} party={party} />
        <Holder id={id} {...company} />
      </div>
    </article>
  );
}

/** `prize`: the quest's own, told apart. */
export function FindsGained({ finds, prize, ...company }: { finds: FindId[]; prize?: FindId | null } & Company) {
  const [open, setOpen] = useState<FindId | null>(null);
  // two of the same are told of once, with their number
  const ids = [...new Set(finds)];
  const cards = notable(ids, prize);
  const rest = ids.filter((id) => !cards.includes(id));
  const best = greatest(cards);
  useEffect(() => {
    if (!best) return;
    const timer = window.setTimeout(() => audio.play(gradeOf(best) === 5 ? 'find_peerless' : 'find_renowned'), FIRST * 1000);
    return () => clearTimeout(timer);
  }, [best]);
  if (!ids.length) return null;
  return (
    <section className="flex w-full flex-col gap-1.5">
      <h2 className="f-kicker">{t('result.finds')}</h2>
      {cards.map((id, i) => (
        <Card key={id} id={id} prize={id === prize} delay={FIRST + i * APART} company={company} />
      ))}
      {rest.length > 0 && (
        <>
          {cards.length > 0 && <h3 className="f-kicker mt-1 !text-[0.66rem]">{t('result.moreFinds')}</h3>}
          <ul className="flex flex-wrap justify-center gap-1.5">
            {rest.map((id) => {
              const n = finds.filter((f) => f === id).length;
              return (
                <li key={id}>
                  <button
                    className={`f-choice flex min-h-11 items-center gap-1.5 py-1 pr-2.5 pl-1 text-left ${open === id ? 'is-on' : ''}`}
                    aria-expanded={open === id}
                    onClick={() => {
                      audio.play('click');
                      setOpen(open === id ? null : id);
                    }}
                  >
                    <FindArt id={id} size={34} />
                    <span className="font-display text-[0.78rem] leading-tight font-bold text-[#f0dcb4]">
                      {t(`item.${id}.name`)}
                      {n > 1 && ` ×${n}`}
                      <span className="block text-[0.7rem]" style={{ color: GRADE_COLOR[gradeOf(id)] }}>
                        {t(`grade.${gradeOf(id)}`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {open && rest.includes(open) && <Card key={open} id={open} prize={false} company={company} />}
        </>
      )}
    </section>
  );
}
