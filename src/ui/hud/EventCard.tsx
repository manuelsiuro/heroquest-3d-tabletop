import type { EventCardId } from '../../content/events';
import { echoById } from '../../engine/echoes';
import type { HeroClass, RoomKind } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { eventDesc, eventIsGood, roomIsGood } from '../contentText';
import { Icon, type IconName } from '../forge/icons';
import { TraderPortrait } from '../market/Trader';

/** A dungeon event card drawn, what a room held, or what the company comes upon that it brought about in the vale (or a puzzle's clue): shown a few seconds under the top bar. */
export type EventCardState = { id: number } & ({ kind: 'event'; card: EventCardId } | { kind: 'room'; room: RoomKind; hero: HeroClass } | { kind: 'echo'; echoes: string[] });

const ROOM_ICON: Record<RoomKind, IconName> = { ambush: 'skull', omen: 'flame', shrine: 'candle', cache: 'coin', reliquary: 'crown' };

export function EventCard({ card, open }: { card: EventCardState; /** Open ground: no dungeon. */ open: boolean }) {
  useLang();
  const echo = card.kind === 'echo' ? echoById(card.echoes[0]) : undefined;
  const good = card.kind === 'event' ? eventIsGood(card.card) : card.kind === 'echo' || roomIsGood(card.room);
  const icon: IconName = card.kind === 'room' ? ROOM_ICON[card.room] : card.kind === 'echo' ? (echo?.when ? 'hand' : 'speech') : good ? 'candle' : 'skull';
  const kicker = card.kind === 'event' ? t(open ? 'hud.event.open' : 'hud.event') : card.kind === 'echo' ? t(echo?.when ? 'hud.echo' : 'hud.clue') : t('hud.roomKicker', { hero: t(`hero.${card.hero}.name`) });
  const glow = good ? 'rgba(255,190,90,0.9)' : 'rgba(255,70,30,0.9)';
  // phones: under the hero row (74px tall), where the tutorial tip goes (no events in the tutorial)
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[var(--topbar-h,calc(var(--safe-top)+70px))] z-[25] flex justify-center px-3 max-sm:top-[calc(var(--topbar-h,calc(var(--safe-top)+70px))+82px)]"
      role="status"
    >
      <div key={card.id} className="forge-ui f-panel anim-rise flex w-[min(21.25rem,100%)] items-start gap-3 py-3 pr-4 pl-3 [--fw:14px]">
        {echo?.who ? (
          <TraderPortrait id={echo.who} size={52} />
        ) : (
          <span className={`f-medal !h-10 !w-10 shrink-0 ${good ? 'text-[#ffcf8a]' : 'text-[#ff8a6a]'}`} aria-hidden="true">
            <Icon name={icon} size={20} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="f-kicker block !text-[0.66rem] !tracking-[0.22em]">{kicker}</span>
          {card.kind === 'event' ? (
            <>
              <span className="f-title block text-[1rem] leading-tight" style={{ textShadow: `0 0 14px ${glow}` }}>
                {t(`event.${card.card}`)}
              </span>
              <span className="mt-0.5 block text-[0.86rem] leading-snug text-pretty text-[#d6c4a1]">{eventDesc(card.card)}</span>
            </>
          ) : card.kind === 'echo' ? (
            card.echoes.map((id) => (
              <span key={id} className="mt-0.5 block text-[0.92rem] leading-snug text-pretty text-[#e3d3b4]">
                {t(`echo.${id}`)}
              </span>
            ))
          ) : (
            <span className="f-title mt-0.5 block text-[0.92rem] leading-snug text-pretty" style={{ textShadow: `0 0 14px ${glow}` }}>
              {t(`room.${card.room}`)}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
