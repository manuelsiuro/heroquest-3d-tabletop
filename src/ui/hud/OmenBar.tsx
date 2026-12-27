// The moves the bosses have announced, by name, under the hero cards: a tap or a key tells what each
// does and how to answer it, though the boss stands off the screen or would be struck by the tap.
import { moveKey } from '../../content/bosses';
import { omens } from '../../engine/traits/omens';
import type { GameState, MonsterState } from '../../engine/types';
import { t } from '../../i18n';
import { cap, monsterName, tr } from '../text';

export function OmenBar({ state: s, onTell }: { state: GameState; onTell(m: MonsterState): void }) {
  const list = omens(s);
  if (!list.length) return null;
  return (
    <div className="omen-bar forge-ui pointer-events-none absolute left-2 z-10 flex flex-col items-start gap-1 max-sm:top-[calc(var(--topbar-h,calc(var(--safe-top)+70px))+80px)] sm:top-[var(--topbar-h,calc(var(--safe-top)+70px))] sm:left-[16rem]" role="status">
      {list.map((m) => {
        const { due, hero } = m.omen!;
        const rounds = due - s.round + 1;
        return (
          <button
            key={m.id}
            className="f-plate pointer-events-auto flex min-h-11 items-center gap-2 px-3 py-1 text-left text-[0.8rem] leading-tight text-[#ffd9c4] shadow-[inset_3px_0_0_#ff3b52]"
            onClick={() => onTell(m)}
          >
            <span className="f-num text-[1.1rem] text-[#ff8a8a]" aria-hidden="true">
              !
            </span>
            <span>
              <span className="f-title block text-[0.8rem]">{t(moveKey(m)!)}</span>
              <span className="block text-[0.72rem] text-[#d6c4a1]">
                {cap(tr(monsterName(m)))} · {t('omen.when', { n: rounds })}
                {hero && ` ${t('omen.target', { hero: t(`hero.${hero}.name`) })}`}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
