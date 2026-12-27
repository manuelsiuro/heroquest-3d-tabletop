// What a page of Help is made of. Each part says what the search looks at: a topic (`data-topic`, its
// own words in `data-words`), the list folded away in it (`data-list`), and that list's entries (`data-entry`).
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { EventCardDef } from '../../../content/events';
import { MONSTERS } from '../../../content/monsters';
import type { BeltItem, MonsterType, TrinketId } from '../../../engine/types';
import { t } from '../../../i18n';
import { eventDesc, foeBehaviour } from '../../contentText';
import { Icon } from '../../forge/icons';
import { ItemArt } from '../../forge/itemArt';
import { StatIcon } from '../../forge/stats';

/** A search is on: every list is unfolded, for it to look in. */
export const Searching = createContext(false);

export function Topic({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <section data-topic className="mb-5">
      <div data-words>
        <h3 className="f-title mb-1 text-[1.02rem]">{title}</h3>
        {body && <p className="text-[0.95rem] leading-relaxed text-[#e3d3b4]">{body}</p>}
      </div>
      {children}
    </section>
  );
}

/** A long list, folded away until asked for (it is made only then). */
export function List({ title, n, children }: { title: string; /** How many there are, where the title does not say it. */ n?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const shown = useContext(Searching) || open;
  return (
    <div data-list className="mt-2">
      <button className="f-choice flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left text-[0.9rem] leading-tight font-bold text-[#f0dcb4]" aria-expanded={shown} onClick={() => setOpen(!open)}>
        <span data-list-title className="min-w-0 flex-1">
          {title}
        </span>
        {n !== undefined && <span className="f-num text-[0.8rem] font-normal text-[#a8977a]">{n}</span>}
        <Icon name="chevron" size={14} className={`shrink-0 text-[#d9a35a] transition-transform ${shown ? 'rotate-180' : ''}`} />
      </button>
      {shown && <div className="pt-2.5 pb-1">{children}</div>}
    </div>
  );
}

/** One event card in a list: its name and copies (a boon's name in gold), then what it does. */
export function EventItem({ card, good = false }: { card: EventCardDef; good?: boolean }) {
  return (
    <li data-entry className="f-socket px-3 py-2 text-[0.86rem] leading-snug">
      <span className={`block font-bold ${good ? 'text-[#ffd59a]' : 'text-[#f0dcb4]'}`}>
        {t(`event.${card.id}`)} <span className="f-num text-[0.78rem] font-normal text-[#a8977a]">×{card.copies}</span>
      </span>
      <span className="text-[#cdbb98]">{eventDesc(card.id)}</span>
    </li>
  );
}

/** A table of foes: their dice, and how each fights. `lore`: a line on each (the catalogue's creatures have none). */
export function FoeTable({ types, lore }: { types: readonly MonsterType[]; lore?: boolean }) {
  return (
    <table className="w-full text-left text-[0.9rem] text-[#e3d3b4]">
      <thead className="f-kicker !text-[0.66rem] !tracking-[0.08em]">
        <tr>
          <th className="py-1 font-normal">{t('help.foe')}</th>
          {(['body', 'attack', 'defence', 'mind', 'speed'] as const).map((k) => (
            <th key={k} className="px-1 py-1 text-center font-normal" title={t(`stat.${k}`)}>
              <StatIcon stat={k} size={15} label={t(`stat.${k}`)} className="justify-center" />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {types.map((m) => {
          const d = MONSTERS[m];
          const ways = foeBehaviour(m);
          return (
            <tr key={m} data-entry className="border-t border-[rgba(200,160,110,0.14)]">
              <td className="py-1.5">
                <span className="font-bold text-[#f0dcb4]">{t(`monster.${m}`)}</span>
                {lore && <span className="block text-[0.75rem] text-[#a8977a]">{t(`monster.${m}.lore`)}</span>}
                {ways && <span className="mt-0.5 block text-[0.8rem] leading-snug text-[#d9b277]">{ways}</span>}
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
  );
}

/** Each thing's name and its rule. */
export function Rules<K extends string>({ of, name, rule }: { of: readonly K[]; name(k: K): string; rule(k: K): string }) {
  return (
    <dl className="mt-2 grid gap-x-3 gap-y-1.5 text-[0.9rem] sm:grid-cols-[auto_1fr]">
      {of.map((k) => (
        <div key={k} data-entry className="contents">
          <dt className="font-bold text-[#f0dcb4]">{name(k)}</dt>
          <dd className="mb-1 text-[#cdbb98] sm:mb-0">{rule(k)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A picture, a name and a line, two to a row where there is room. */
export const Pictured = ({ children }: { children: ReactNode }) => <ul className="grid gap-2.5 sm:grid-cols-2">{children}</ul>;

export const PicturedItem = ({ art, name, children }: { art: ReactNode; name: ReactNode; children: ReactNode }) => (
  <li data-entry className="flex items-start gap-2.5">
    {art}
    <p className="min-w-0 text-[0.88rem] leading-snug text-[#cdbb98]">
      <span className="block font-bold text-[#f0dcb4]">{name}</span>
      {children}
    </p>
  </li>
);

/** Items or trinkets with their rules. */
export const Goods = <K extends BeltItem | TrinketId>({ of, rule }: { of: readonly K[]; rule(id: K): string }) => (
  <Pictured>
    {of.map((id) => (
      <PicturedItem key={id} art={<ItemArt id={id} size={48} />} name={t(`item.${id}.name`)}>
        {rule(id)}
      </PicturedItem>
    ))}
  </Pictured>
);

/** Small cards of words, two to a row where there is room. */
export const Cards = ({ children }: { children: ReactNode }) => <ul className="grid gap-1.5 sm:grid-cols-2">{children}</ul>;

export const Card = ({ name, tone = 'text-[#ffd59a]', children }: { name: string; tone?: string; children: ReactNode }) => (
  <li data-entry className="f-socket px-3 py-2 text-[0.86rem] leading-snug text-[#cdbb98]">
    <b className={`block ${tone}`}>{name}</b>
    {children}
  </li>
);
