// The inventory's Deep Vaults finds: what the hero wears in each slot, what they carry (wear it,
// use it, hand it over), the gems and the company's runes. Shown only to a hero who has any.
import { FINDS, type FindId } from '../../content/finds/finds';
import { FIND_SLOTS, type FindSlot } from '../../content/finds/powers';
import { wearable } from '../../engine/finds/carry';
import { canUseFind } from '../../engine/finds/targets';
import type { GameState, HeroClass, HeroState } from '../../engine/types';
import { t } from '../../i18n';
import { findText } from '../findText';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';

export interface FindActions {
  wear(hero: HeroClass, id: FindId): void;
  shed(hero: HeroClass, slot: FindSlot): void;
  give(hero: HeroClass, to: HeroClass, id: FindId): void;
  use(id: FindId): void;
}

const BTN = 'f-btn shrink-0 !min-h-10 !px-3 !text-[0.8rem]';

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

const Kicker = ({ children }: { children: string }) => <h4 className="f-kicker mt-3 mb-1.5 !text-[0.62rem]">{children}</h4>;

export function Finds({ s, h, busy, on }: { s: GameState; h: HeroState; busy: boolean; on: FindActions }) {
  const f = h.finds;
  if (!f) return null;
  const free = s.phase === 'heroes' && h.alive && !busy;
  const mine = free && s.active === h.id;
  const others = s.heroes.filter((o) => o.id !== h.id && o.alive);
  // one portrait a companion: a tap hands it over
  const give = (id: FindId) =>
    others.map((o) => {
      const label = t('find.give', { hero: t(`hero.${o.id}.name`) });
      return (
        <button key={o.id} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm transition hover:brightness-125 disabled:opacity-50" disabled={!free} aria-label={label} title={label} onClick={() => on.give(h.id, o.id, id)}>
          <FramedPortrait cls={o.id} size={36} />
        </button>
      );
    });
  const worn = FIND_SLOTS.filter((slot) => f.worn[slot]);
  return (
    <section className="mt-4">
      <h3 className="f-kicker mb-2">{t('find.title')}</h3>
      {worn.length > 0 && (
        <ul className="grid gap-2.5">
          {worn.map((slot) => (
            <Row key={slot} id={f.worn[slot]!} note={t(`find.slot.${slot}`)}>
              <button className={BTN} disabled={!free} onClick={() => on.shed(h.id, slot)}>
                {t('find.shed')}
              </button>
            </Row>
          ))}
        </ul>
      )}
      {f.pack.length > 0 && (
        <>
          <Kicker>{t('find.pack')}</Kicker>
          <ul className="grid gap-2.5">
            {f.pack.map((p) => {
              const r = FINDS[p.id];
              const wait = Math.max(0, (p.ready ?? 0) - s.round);
              const err = mine ? canUseFind(s, h, p.id) : null;
              const note = r.kind === 'use' && r.use.every ? (wait ? t('find.resting', { n: wait }) : t('find.ready')) : `×${p.left}`;
              return (
                <Row key={p.id} id={p.id} note={note} why={err && err !== 'err.findResting' ? t(err) : undefined}>
                  <button className={`${BTN} ${mine && !err ? 'f-btn-ember' : ''}`} disabled={!mine || Boolean(err)} onClick={() => on.use(p.id)}>
                    {t('find.use')}
                  </button>
                  {give(p.id)}
                </Row>
              );
            })}
          </ul>
        </>
      )}
      {f.spare.length > 0 && (
        <>
          <Kicker>{t('find.spare')}</Kicker>
          <ul className="grid gap-2.5">
            {f.spare.map((id, i) => {
              const r = FINDS[id];
              const can = wearable(h.cls, id);
              return (
                <Row key={`${id}${i}`} id={id} note={r.kind === 'worn' ? t(`find.slot.${r.slot}`) : ''} why={can ? undefined : t('err.findForbidden')}>
                  {can && (
                    <button className={`${BTN} ${free ? 'f-btn-ember' : ''}`} disabled={!free} onClick={() => on.wear(h.id, id)}>
                      {t('find.wear')}
                    </button>
                  )}
                  {give(id)}
                </Row>
              );
            })}
          </ul>
        </>
      )}
      {(['gems', 'runes'] as const).map(
        (k) =>
          f[k].length > 0 && (
            <div key={k}>
              <Kicker>{t(`find.${k}`)}</Kicker>
              <ul className="grid gap-2.5">
                {f[k].map((id, i) => (
                  <Row key={`${id}${i}`} id={id} />
                ))}
              </ul>
            </div>
          ),
      )}
    </section>
  );
}
