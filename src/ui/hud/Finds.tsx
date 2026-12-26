// A hero's finds: what they wear in each slot, and what they carry (wear it, use it, hand it over).
// Shown in the quest's inventory and at the camp (ui/market/HeroPack.tsx), to a hero who has any.
import { Fragment } from 'react';
import { FINDS, type FindId } from '../../content/finds/finds';
import { FIND_SLOTS, slotOf, type FindSlot } from '../../content/finds/powers';
import { isRune, wearable } from '../../engine/finds/carry';
import type { HeroClass, PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { findText } from '../findText';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';

export interface FindActions {
  wear(hero: HeroClass, id: FindId): void;
  shed(hero: HeroClass, slot: FindSlot): void;
  give(hero: HeroClass, to: HeroClass, id: FindId): void;
}

/** In a quest: the round, whether it is this hero's turn, why they cannot use a find now (an error's key), and its use. */
export interface FindUse {
  round: number;
  mine: boolean;
  error(id: FindId): string | null;
  use(id: FindId): void;
}

const BTN = 'f-btn shrink-0 !min-h-11 !px-3 !text-[0.8rem]';

export const hasFinds = ({ finds: f }: Pick<PartyHero, 'finds'>): boolean => Boolean(f.spare.length || f.pack.length || Object.keys(f.worn).length);

/** One find: its picture, its name (`note` after it), its rule, and what can be done with it. */
function Row({ id, note, why, children }: { id: FindId; note?: string; why?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <FindArt id={id} size={44} />
      <div className="min-w-0 flex-1">
        <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">
          {t(`item.${id}.name`)} {note && <span className="f-num text-[0.78rem] text-[#e8c27a]">{note}</span>}
        </p>
        <p className="text-[0.74rem] leading-snug text-[#a8977a]">{findText(id)}</p>
        {why && <p className="text-[0.72rem] leading-snug text-[#d98a5a] italic">{why}</p>}
        {children && <div className="mt-1.5 flex flex-wrap gap-1.5">{children}</div>}
      </div>
    </li>
  );
}

const Kicker = ({ children }: { children: string }) => <h4 className="f-kicker mt-3 mb-1.5 !text-[0.66rem]">{children}</h4>;

export interface FindRow {
  key: string;
  group: 'worn' | 'pack' | 'spare';
  id: FindId;
  note: string;
  why?: string;
  actions: React.ReactNode;
}

interface FindsProps {
  h: PartyHero;
  /** Who a find may be handed to. */
  others: HeroClass[];
  /** Whether anything may change now. */
  free: boolean;
  /** A line about them all. */
  hint?: string;
  on: FindActions;
  /** In a quest only. */
  use?: FindUse;
}

/** Every find of a hero, with what can be done with it. */
export function findRows({ h, others, free, on, use }: FindsProps): FindRow[] {
  const f = h.finds;
  // one portrait a companion: a tap hands it over
  const give = (id: FindId) =>
    others.map((o) => {
      const label = t('find.give', { hero: t(`hero.${o}.name`) });
      return (
        <button key={o} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm transition hover:brightness-125 disabled:opacity-50" disabled={!free} aria-label={label} title={label} onClick={() => on.give(h.cls, o, id)}>
          <FramedPortrait cls={o} size={36} />
        </button>
      );
    });
  /** What is left of a find to use, or how long it still rests. */
  const packNote = (id: FindId, left: number, ready = 0) => {
    const r = FINDS[id];
    if (r.kind !== 'use' || !r.use.every) return `×${left}`;
    const wait = use ? Math.max(0, ready - use.round) : 0;
    return `${left > 1 ? `×${left} · ` : ''}${wait ? t('find.resting', { n: wait }) : t('find.ready')}`;
  };
  return [
    ...FIND_SLOTS.filter((slot) => f.worn[slot]).map((slot): FindRow => ({
      key: `worn:${slot}`,
      group: 'worn',
      id: f.worn[slot]!,
      note: t(`find.slot.${slot}`),
      actions: (
        <button className={BTN} disabled={!free} onClick={() => on.shed(h.cls, slot)}>
          {t('find.shed')}
        </button>
      ),
    })),
    ...f.pack.map((p): FindRow => {
      const err = use?.mine ? use.error(p.id) : null;
      const can = Boolean(use?.mine && !err);
      return {
        key: `pack:${p.id}`,
        group: 'pack',
        id: p.id,
        note: packNote(p.id, p.left, p.ready),
        why: err && err !== 'err.findResting' ? t(err) : undefined,
        actions: (
          <>
            {use && (
              <button className={`${BTN} ${can ? 'f-btn-ember' : ''}`} disabled={!can} onClick={() => use.use(p.id)}>
                {t('find.use')}
              </button>
            )}
            {give(p.id)}
          </>
        ),
      };
    }),
    ...f.spare.map((id, i): FindRow => {
      const can = wearable(h.cls, id);
      return {
        key: `spare:${id}${i}`,
        group: 'spare',
        id,
        note: t(`find.slot.${slotOf(FINDS[id])!}`),
        why: can ? undefined : t('err.findForbidden'),
        actions: (
          <>
            {can && (
              <button className={`${BTN} ${free ? 'f-btn-ember' : ''}`} disabled={!free} onClick={() => on.wear(h.cls, id)}>
                {t('find.wear')}
              </button>
            )}
            {!isRune(id) && give(id)}
          </>
        ),
      };
    }),
  ];
}

export function Finds(props: FindsProps) {
  if (!hasFinds(props.h)) return null;
  const rows = findRows(props);
  return (
    <section className="mt-4 first:mt-0">
      <h3 className="f-kicker mb-2">{t('find.title')}</h3>
      {props.hint && <p className="mb-2 text-[0.74rem] leading-snug text-[#a8977a] italic">{props.hint}</p>}
      {(['worn', 'pack', 'spare'] as const).map((group) => {
        const list = rows.filter((r) => r.group === group);
        return (
          list.length > 0 && (
            <Fragment key={group}>
              {group !== 'worn' && <Kicker>{t(`find.${group}`)}</Kicker>}
              <ul className="grid gap-2.5">
                {list.map((r) => (
                  <Row key={r.key} id={r.id} note={r.note} why={r.why}>
                    {r.actions}
                  </Row>
                ))}
              </ul>
            </Fragment>
          )
        );
      })}
    </section>
  );
}
