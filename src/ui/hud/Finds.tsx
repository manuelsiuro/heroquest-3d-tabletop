// A hero's finds: what they wear in each slot, and what they carry (wear it, use it, hand it over).
// Shown in the quest's inventory and at the camp (ui/market/HeroPack.tsx), to a hero who has any.
import { Fragment, useEffect, useState } from 'react';
import { FINDS, type FindId } from '../../content/finds/finds';
import { FIND_SLOTS, slotOf, type FindSlot } from '../../content/finds/powers';
import { isAwake } from '../../content/finds/sum';
import { isRune, newFinds, wearable } from '../../engine/finds/carry';
import type { HeroClass, PartyHero } from '../../engine/types';
import { t } from '../../i18n';
import { FindLines } from '../finds/FindLines';
import { useFindOrder } from '../finds/FindOrderBar';
import { inOrder, type FindOrder } from '../finds/order';
import { NewMark } from '../forge/grade';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';

export interface FindActions {
  wear(hero: HeroClass, id: FindId): void;
  shed(hero: HeroClass, slot: FindSlot): void;
  give(hero: HeroClass, to: HeroClass, id: FindId): void;
  /** The player has looked at these: they are new no more. */
  look(hero: HeroClass, ids: FindId[]): void;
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

/** One find: its picture, its name (`note` after it), what it does, and what can be done with it. */
function Row({ id, note, fresh, awake, lines, why, children }: { id: FindId; note?: string; fresh?: boolean; awake?: boolean; lines: React.ReactNode; why?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <FindArt id={id} size={44} awake={awake} />
      <div className="min-w-0 flex-1">
        <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">
          {t(`item.${id}.name`)} {note && <span className="f-num text-[0.78rem] text-[#e8c27a]">{note}</span>} {fresh && <NewMark />}
        </p>
        {lines}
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
  /** Not looked at yet. */
  fresh: boolean;
  /** A relic that has woken. */
  awake: boolean;
  /** What its card says. */
  lines: React.ReactNode;
  why?: string;
  actions: React.ReactNode;
}

interface FindsProps {
  h: PartyHero;
  /** The company, whom a find might suit better. */
  party: readonly PartyHero[];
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

/** Every find of a hero, with what can be done with it. `wear`: what the button to put one on says. */
export function findRows({ h, party, others, free, on, use }: FindsProps, order: FindOrder = { by: 'kind', kind: null }, wear = 'find.wear'): FindRow[] {
  const f = h.finds;
  const fresh = new Set(newFinds(h));
  // one portrait a companion: a tap hands it over
  const give = (id: FindId) =>
    others.length > 0 && (
      <span className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('find.giveTo')}>
        <span className="ml-1 text-[0.78rem] text-[#b8a78a]" aria-hidden="true">
          {t('find.giveTo')}
        </span>
        {others.map((o) => {
          const label = t('find.give', { hero: t(`hero.${o}.name`) });
          return (
            <button key={o} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm transition hover:brightness-125 disabled:opacity-50" disabled={!free} aria-label={label} title={label} onClick={() => on.give(h.cls, o, id)}>
              <FramedPortrait cls={o} size={36} />
            </button>
          );
        })}
      </span>
    );
  /** What is left of a find to use, or how long it still rests. */
  const packNote = (id: FindId, left: number, ready = 0) => {
    const r = FINDS[id];
    if (r.kind !== 'use' || !r.use.every) return `×${left}`;
    const wait = use ? Math.max(0, ready - use.round) : 0;
    return `${left > 1 ? `×${left} · ` : ''}${wait ? t('find.resting', { n: wait }) : t('find.ready')}`;
  };
  const worn = FIND_SLOTS.filter((slot) => f.worn[slot]).map((slot): FindRow => ({
    key: `worn:${slot}`,
    group: 'worn',
    id: f.worn[slot]!,
    fresh: fresh.has(f.worn[slot]!),
    awake: isAwake(h, f.worn[slot]!),
    lines: <FindLines id={f.worn[slot]!} party={party} />,
    note: t(`find.slot.${slot}`),
    actions: (
      <button className={BTN} disabled={!free} onClick={() => on.shed(h.cls, slot)}>
        {t('find.shed')}
      </button>
    ),
  }));
  const pack = f.pack.map((p): FindRow => {
    const err = use?.mine ? use.error(p.id) : null;
    const can = Boolean(use?.mine && !err);
    return {
      key: `pack:${p.id}`,
      group: 'pack',
      id: p.id,
      fresh: fresh.has(p.id),
      awake: false,
      lines: <FindLines id={p.id} />,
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
  });
  const spare = f.spare.map((id, i): FindRow => {
    const can = wearable(h.cls, id);
    return {
      key: `spare:${id}${i}`,
      group: 'spare',
      id,
      fresh: fresh.has(id),
      awake: isAwake(h, id),
      lines: <FindLines id={id} h={h} party={party} />,
      note: t(`find.slot.${slotOf(FINDS[id])!}`),
      why: can ? undefined : t('err.findForbidden'),
      actions: (
        <>
          {can && (
            <button className={`${BTN} ${free ? 'f-btn-ember' : ''}`} disabled={!free} onClick={() => on.wear(h.cls, id)}>
              {t(wear)}
            </button>
          )}
          {!isRune(id) && give(id)}
        </>
      ),
    };
  });
  return [worn, pack, spare].flatMap((rows) => inOrder(rows, order));
}

export function Finds(props: FindsProps) {
  const { h, on } = props;
  const { order, bar } = useFindOrder(h);
  // everything is told of here at once: what was new when the list opened keeps its mark while it is read
  const [seen, setSeen] = useState<{ of: HeroClass; ids: FindId[] }>({ of: h.cls, ids: [] });
  const fresh = newFinds(h).join();
  useEffect(() => {
    if (!fresh) return;
    const ids = fresh.split(',') as FindId[];
    setSeen((s) => ({ of: h.cls, ids: s.of === h.cls ? [...s.ids, ...ids] : ids }));
    on.look(h.cls, ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h.cls, fresh]);
  if (!hasFinds(h)) return null;
  const rows = findRows(props, order).map((r) => (seen.of === h.cls && seen.ids.includes(r.id) ? { ...r, fresh: true } : r));
  return (
    <section className="mt-4 first:mt-0">
      <h3 className="f-kicker mb-2">{t('find.title')}</h3>
      {props.hint && <p className="mb-2 text-[0.74rem] leading-snug text-[#a8977a] italic">{props.hint}</p>}
      {bar}
      {(['worn', 'pack', 'spare'] as const).map((group) => {
        const list = rows.filter((r) => r.group === group);
        return (
          list.length > 0 && (
            <Fragment key={group}>
              {group !== 'worn' && <Kicker>{t(`find.${group}`)}</Kicker>}
              <ul className="grid gap-2.5">
                {list.map((r) => (
                  <Row key={r.key} id={r.id} note={r.note} fresh={r.fresh} awake={r.awake} lines={r.lines} why={r.why}>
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
