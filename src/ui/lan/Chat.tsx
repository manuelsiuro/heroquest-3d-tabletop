// What the players say to each other: typed, or with one tap that each reads in their own language.
import { useEffect, useRef, useState } from 'react';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { LONGEST } from '../../table/orders';
import type { Shown } from '../../table/protocol';
import { PHRASES, type ChatLine, type PlayerId } from '../../table/types';
import { useTransient } from '../components/hooks';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { COLOUR, INPUT } from './parts';
import type { LanSession } from './session';

export function Line({ line, room }: { line: ChatLine; room: Shown }) {
  const by = room.players.find((p) => p.id === line.by);
  return (
    <p className="text-[0.95rem] leading-snug break-words text-[#f0dcb4]">
      <b style={{ color: by ? COLOUR[by.colour] : undefined }}>{by?.name ?? '…'}</b> {line.phrase ? t(`lan.say.${line.phrase}`) : line.text}
    </p>
  );
}

/** The chat's button at the screen's edge, and the last thing said beside it. `up`: the screen it stands on. */
export function Corner({ session, room, you, up, onMark }: { session: LanSession; room: Shown; you: PlayerId; up: string; /** Points at a place on the board (none: there is no board). */ onMark?(): void }) {
  const { chat } = room;
  const last = chat.at(-1);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [read, setRead] = useState(last?.id ?? 0);
  const [fresh, setFresh] = useTransient<ChatLine>(6000);
  const heard = useRef(last?.id ?? 0);
  useEffect(() => {
    if (!last || last.id <= heard.current) return;
    heard.current = last.id;
    if (open) return setRead(last.id);
    if (last.by === you || muted) return;
    audio.play('page');
    setFresh(last);
  }, [last, open, muted, you, setFresh]);
  const unread = chat.filter((l) => l.id > read && l.by !== you).length;
  return (
    <>
      <div className="forge-ui lan-corner pointer-events-none fixed z-[45] flex items-center gap-2" data-up={up}>
        {fresh && !open && (
          <span className="f-plate anim-rise max-w-[min(17rem,60vw)] px-3 py-1.5" role="status">
            <Line line={fresh} room={room} />
          </span>
        )}
        <button
          className="f-btn f-btn-icon pointer-events-auto relative"
          onClick={() => {
            setOpen(true);
            setRead(last?.id ?? 0);
          }}
          aria-label={unread ? `${t('lan.chat')} · ${t('lan.chat.unread', { n: unread })}` : t('lan.chat')}
          title={t('lan.chat')}
        >
          <Icon name="speech" size={19} />
          {unread > 0 && <span className="f-num absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c4122e] px-1 text-[0.75rem] text-white">{unread}</span>}
        </button>
      </div>
      {open && (
        <ChatPanel
          session={session}
          room={room}
          muted={muted}
          onMute={() => setMuted((m) => !m)}
          onMark={
            onMark &&
            (() => {
              setOpen(false);
              onMark();
            })
          }
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ChatPanel({ session, room, muted, onMute, onMark, onClose }: { session: LanSession; room: Shown; muted: boolean; onMute(): void; onMark?(): void; onClose(): void }) {
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [room.chat.length]);
  // a phone's keyboard makes the page shorter while the chat is open (or else it slides the words out of sight)
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
    const was = meta?.content;
    if (meta) meta.content += ', interactive-widget=resizes-content';
    const last = () => end.current?.scrollIntoView({ block: 'end' });
    window.addEventListener('resize', last);
    return () => {
      window.removeEventListener('resize', last);
      if (meta && was) meta.content = was;
    };
  }, []);
  const say = async () => {
    const words = text.trim();
    if (!words) return;
    setText('');
    // (not sent: it is there to be sent again)
    if (await session.order({ o: 'say', text: words })) setText((now) => now || words);
  };
  return (
    <Modal
      title={t('lan.chat')}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-col gap-2">
          <div className="flex max-h-[6.5rem] flex-wrap gap-1.5 overflow-y-auto [@media(max-height:520px)]:max-h-12">
            {PHRASES.map((id) => (
              <button key={id} className="f-choice min-h-11 px-3 text-[0.86rem]" onClick={() => void session.order({ o: 'phrase', id })}>
                {t(`lan.say.${id}`)}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void say();
            }}
          >
            <input className={`${INPUT} min-w-0 flex-1`} maxLength={LONGEST} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('lan.chat.write')} aria-label={t('lan.chat.write')} autoComplete="off" />
            <button className="f-btn f-btn-ember !min-h-11" disabled={!text.trim()}>
              {t('lan.chat.send')}
            </button>
          </form>
        </div>
      }
    >
      <div className="mb-2 flex flex-wrap gap-2">
        {onMark && (
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" onClick={onMark}>
            <Icon name="eye" size={15} /> {t('lan.chat.mark')}
          </button>
        )}
        <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" aria-pressed={muted} onClick={onMute}>
          {t(muted ? 'lan.chat.unmute' : 'lan.chat.mute')}
        </button>
      </div>
      <div className="flex min-h-24 flex-col gap-1.5" role="log">
        {room.chat.length ? room.chat.map((l) => <Line key={l.id} line={l} room={room} />) : <p className="text-[#cdbb98] italic">{t('lan.chat.empty')}</p>}
        <div ref={end} />
      </div>
    </Modal>
  );
}
