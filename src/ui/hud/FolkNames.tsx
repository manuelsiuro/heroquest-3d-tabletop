// Who is who in a village: the names over the villagers and traders, with a mark over those who have
// something the company has not heard. A tap on a name walks up to them.
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import type { FolkId } from '../../content/world/folk';
import { activeHero, boardOfState, folkOf } from '../../engine/queries';
import { unheardFrom, type Unheard } from '../../engine/talk';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import type { Board } from '../screens/game/board';
import { Icon, type IconName } from '../forge/icons';
import { cap, folkName, folkTitle, tr } from '../text';
import { layNames, NAME_H } from '../vale/names';
import { freeBox } from './GoalPointer';

const MARK: Record<Unheard, { icon: IconName; cls: string }> = {
  reward: { icon: 'coin', cls: 'text-[#ffd36a]' },
  work: { icon: 'scroll', cls: 'text-[#ff9a4a]' },
  news: { icon: 'speech', cls: 'text-[#a9d4ff]' },
};
const FIRST: Unheard[] = ['reward', 'work', 'news'];

/** What a villager has for the company: its own sign for each, not only its own colour. */
export const FolkMark = ({ kind, size }: { kind: Unheard; size: number }) => <Icon name={MARK[kind].icon} size={size} className={`shrink-0 ${MARK[kind].cls}`} />;

export interface Neighbour {
  /** The figure's key on the board. */
  key: string;
  x: number;
  y: number;
  name: string;
  title: string;
  mark: Unheard | null;
}

/** The villagers and traders of a village the company can see, those with something to tell first. */
export function neighbours(s: GameState): Neighbour[] {
  const w = boardOfState(s).w;
  const folk = folkOf(s).map((f) => {
    const id = f.id as FolkId;
    const title = folkTitle(s.questId, id);
    return { key: `folk:${id}`, x: f.x, y: f.y, name: tr(folkName(s.questId, id)), title: title ? tr(title) : '', mark: unheardFrom(s, id) };
  });
  const traders = s.traders.map((x) => ({ key: `trader:${x.id}`, x: x.x, y: x.y, name: t(`trader.${x.trader}.title`), title: t(`trader.${x.trader}.name`), mark: null }));
  const rank = (n: Neighbour) => (n.mark ? FIRST.indexOf(n.mark) : FIRST.length);
  return [...folk, ...traders].filter((n) => s.explored[n.y * w + n.x] === 1).sort((a, b) => rank(a) - rank(b));
}

/** The villager nearest to the acting hero, one with something to tell rather than another as near. */
export function nearestFolk(s: GameState): Neighbour | undefined {
  const h = activeHero(s);
  const far = (n: Neighbour) => Math.max(Math.abs(n.x - h.x), Math.abs(n.y - h.y));
  return neighbours(s).filter((n) => n.key.startsWith('folk:')).sort((a, b) => far(a) - far(b))[0];
}

/** Over a head; where another name is in the way, a little higher, or beside the feet. */
const AT = [-NAME_H - 2, -2 * NAME_H - 4, 34];

export function FolkNames({ state: s, world, onPick }: { state: GameState; world: RefObject<Board | null>; onPick(x: number, y: number): void }) {
  const lang = useLang();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const people = useMemo(() => neighbours(s), [s, lang]);
  const all = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const items = [...all.current!.children] as HTMLElement[];
    const widths = items.map((el) => {
      el.dataset.show = 'full';
      return el.offsetWidth;
    });
    let frame = 0;
    let n = 0;
    let free = freeBox(all.current!, 4);
    const place = () => {
      // (a last frame may come between leaving the village and the clean-up)
      if (!all.current) return;
      frame = requestAnimationFrame(place);
      // the bars seldom move
      if (n++ % 20 === 0) free = freeBox(all.current, 4);
      const names = people.flatMap((p, i) => {
        const at = world.current?.screenOf(p.key);
        return at ? [{ id: p.key, x: at.x, y: at.y, w: widths[i], rank: i }] : [];
      });
      const laid = layNames(names, { x: free.left, y: free.top, w: free.right - free.left, h: free.bottom - free.top }, [], { at: AT });
      items.forEach((el, i) => {
        const spot = laid.get(people[i].key);
        // (a small sign has room for the mark only: without one there is nothing to show)
        const show = !spot || (spot.show === 'sign' && !people[i].mark) ? 'none' : spot.show;
        if (el.dataset.show !== show) el.dataset.show = show;
        if (spot && show !== 'none') el.style.transform = `translate(calc(${spot.x.toFixed(1)}px - 50%), ${spot.y.toFixed(1)}px)`;
      });
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [people, world]);
  return (
    <ul ref={all} className="folk-names forge-ui pointer-events-none absolute inset-0 overflow-hidden" aria-label={t('folk.here')}>
      {people.map((p) => (
        <li key={p.key} className="group absolute top-0 left-0 will-change-transform data-[show=none]:invisible">
          <button
            className={`f-plate is-small pointer-events-auto flex items-center justify-center gap-1.5 px-2.5 text-[0.78rem] whitespace-nowrap group-data-[show=sign]:w-[32px] group-data-[show=sign]:px-0 ${p.mark ? 'text-[#ffe2ac]' : 'text-[#cbbb99]'}`}
            style={{ height: NAME_H }}
            aria-label={[p.name, p.title, p.mark && t(`folk.mark.${p.mark}`)].filter(Boolean).join(' · ')}
            title={[p.title, p.mark && cap(t(`folk.mark.${p.mark}`))].filter(Boolean).join(' · ')}
            onClick={() => onPick(p.x, p.y)}
          >
            {/* a finger’s reach past the small plate */}
            <span className="absolute inset-x-0 -inset-y-1.5" aria-hidden="true" />
            {p.mark && <FolkMark kind={p.mark} size={15} />}
            <span className="group-data-[show=sign]:hidden">{p.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
