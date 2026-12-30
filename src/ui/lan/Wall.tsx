// The shared screen's own: how to join while the company gathers, and what is laid over the game while it is
// played: the way back in, what is said, and a few buttons that show when a mouse moves.
import { useEffect, useState } from 'react';
import { audio } from '../../game/audio';
import { updateSettings, useSettings } from '../../game/settings';
import { t } from '../../i18n';
import type { Shown } from '../../table/protocol';
import { companionsOf, playerOf } from '../../table/seats';
import { HERO_ORDER } from '../../engine/types';
import type { ChatLine } from '../../table/types';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { deskState } from './Desk';
import { Line } from './Chat';
import { Dot, Page } from './parts';
import { Qr } from './Qr';

/** What the others open: this page's own address, unless it is one that only this computer knows. */
export function useAddress(code: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!/^(localhost|127\.|\[)/.test(location.hostname)) return setUrl(`${location.origin}/?join=${code}`);
    let on = true;
    // (in development the pages come from the dev server, not from the host)
    const query = import.meta.env.DEV ? `:${location.port}/?lan&join=${code}` : null;
    void deskState().then((s) => on && setUrl(s?.addresses.length ? `http://${s.addresses[0]}${query ?? `:${s.port}/?join=${code}`}` : null));
    return () => {
      on = false;
    };
  }, [code]);
  return url;
}

/** Before the company sets out, and while somebody is missing. */
export function Lobby({ room, url }: { room: Shown; url: string | null }) {
  return (
    <Page kicker={room.name || t('lan.kicker')} title={t('lan.wall.title')} wide>
      <div className="flex flex-wrap items-center gap-8">
        {url && <Qr url={url} className="w-[min(18rem,40vh)]" />}
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-3">
          <p className="text-[1.1rem] leading-snug text-[#e3d3b4]">{t('lan.wall.scan')}</p>
          {url && <p className="font-mono text-[1.05rem] break-all text-[#ffdf9a]">{url}</p>}
          <ul className="flex flex-col gap-1.5">
            {room.players.map((p) => (
              <li key={p.id} className="f-socket flex min-h-14 items-center gap-3 px-3 py-1.5">
                <Dot {...p} size={32} away={!room.here.includes(p.id)} />
                <span className="min-w-0 flex-1 truncate font-display text-[1.1rem] font-bold text-[#f0dcb4]">{p.name}</span>
                {HERO_ORDER.filter((h) => playerOf(room, h) === p.id).map((h) => (
                  <FramedPortrait key={h} cls={h} size={42} />
                ))}
              </li>
            ))}
            {room.players.length > 0 && companionsOf(room).length > 0 && (
              <li className="f-socket flex min-h-14 items-center gap-3 px-3 py-1.5">
                <span className="min-w-0 flex-1 leading-tight text-[#cdbb98]">{t('lan.companions.play')}</span>
                {companionsOf(room).map((h) => (
                  <FramedPortrait key={h} cls={h} size={42} />
                ))}
              </li>
            )}
          </ul>
          {!room.players.length && <p className="text-[#cdbb98] italic">{t('lan.wall.nobody')}</p>}
        </div>
      </div>
    </Page>
  );
}

/** How long what somebody said stays on the wall. */
const SAID = 9000;

export function WallCorner({ room, url, up, onSettings, onLeave }: { room: Shown; url: string | null; up: string; onSettings(): void; onLeave(): void }) {
  const [now, setNow] = useState(() => Date.now());
  /** When each line came, by this device's own clock. */
  const [came, setCame] = useState<{ line: ChatLine; at: number }[]>([]);
  const [first] = useState(room.chat.at(-1)?.id ?? 0);
  useEffect(() => {
    setCame((had) => {
      const fresh = room.chat.filter((l) => l.id > (had.at(-1)?.line.id ?? first));
      if (fresh.length) audio.play('page');
      return fresh.length ? [...had, ...fresh.map((line) => ({ line, at: Date.now() }))].slice(-20) : had;
    });
  }, [room.chat, first]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const said = came.filter((c) => now - c.at < SAID).slice(-3);
  return (
    <>
      <div className="forge-ui lan-corner lan-corner-wall pointer-events-none fixed z-[45] flex items-end gap-3" data-up={up}>
        {said.length > 0 && (
          <ul className="flex max-w-[min(24rem,40vw)] flex-col gap-1.5" role="log">
            {said.map(({ line }) => (
              <li key={line.id} className="f-plate anim-rise px-3 py-1.5">
                <Line line={line} room={room} />
              </li>
            ))}
          </ul>
        )}
        {url && up !== 'table' && <Qr url={url} className="w-[4.6rem] opacity-80" />}
      </div>
      <WallButtons onSettings={onSettings} onLeave={onLeave} />
    </>
  );
}

/** For whoever sits at the computer: gone again when the mouse rests. */
function WallButtons({ onSettings, onLeave }: { onSettings(): void; onLeave(): void }) {
  const { muted } = useSettings();
  const [stirred, setStirred] = useState(true);
  const [deaf, setDeaf] = useState(!audio.running);
  useEffect(() => {
    let rest = window.setTimeout(() => setStirred(false), 6000);
    const stir = () => {
      setStirred(true);
      window.clearTimeout(rest);
      rest = window.setTimeout(() => setStirred(false), 3000);
    };
    const listen = setInterval(() => setDeaf(!audio.running), 700);
    window.addEventListener('pointermove', stir);
    window.addEventListener('pointerdown', stir);
    return () => {
      window.clearTimeout(rest);
      clearInterval(listen);
      window.removeEventListener('pointermove', stir);
      window.removeEventListener('pointerdown', stir);
    };
  }, []);
  useEffect(() => {
    document.body.style.cursor = stirred ? '' : 'none';
    return () => {
      document.body.style.cursor = '';
    };
  }, [stirred]);
  const whole = document.fullscreenEnabled;
  return (
    <div className={`forge-ui fixed bottom-4 left-36 z-[63] flex items-center gap-2 transition-opacity duration-300 ${stirred || deaf ? '' : 'pointer-events-none opacity-0'}`} data-own>
      {deaf && !muted && <p className="f-plate px-4 py-2.5 text-[#ffe2ac]">{t('lan.wall.sound')}</p>}
      <div className={`gap-1.5 ${stirred ? 'flex' : 'hidden'}`}>
        {whole && (
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>
            {t('lan.wall.full')}
          </button>
        )}
        <button className="f-btn f-btn-icon" onClick={() => updateSettings({ muted: !muted })} aria-label={t(muted ? 'hud.unmute' : 'hud.mute')} title={t(muted ? 'hud.unmute' : 'hud.mute')}>
          <Icon name={muted ? 'soundOff' : 'soundOn'} size={18} />
        </button>
        <button className="f-btn f-btn-icon" onClick={onSettings} aria-label={t('menu.settings')} title={t('menu.settings')}>
          <Icon name="cog" size={18} />
        </button>
        <button className="f-btn f-btn-icon" onClick={onLeave} aria-label={t('lan.role.change')} title={t('lan.role.change')}>
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
