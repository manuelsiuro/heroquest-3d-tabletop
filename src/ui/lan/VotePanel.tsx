// The question the company is answering, over whatever screen is up.
import { useEffect, useState } from 'react';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import type { Shown } from '../../table/protocol';
import { headOf } from '../../table/seats';
import type { PlayerId, Vote } from '../../table/types';
import { mayDecide } from '../../table/votes';
import { Dot } from './parts';
import type { LanSession } from './session';
import { nameOf, orderWords } from './words';

export function VotePanel({ session, room, vote, you }: { session: LanSession; room: Shown; vote: Vote; /** Nobody's (''): it is only shown. */ you: PlayerId }) {
  // when it was asked by this device's own clock: the host's may be hours away
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    audio.play('page');
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);
  const mine = vote.picks[you];
  const settles = headOf(room) === you && mayDecide({ here: room.here, vote: { ...vote, since } }, now);
  const left = vote.closes ? Math.max(0, Math.ceil((vote.closes - vote.since - (now - since)) / 1000)) : null;
  const only = vote.options.length === 1;
  const answers = [...vote.options.map((o, i) => ({ option: i as number | null, words: orderWords(o.order, room, session.view.link.packs) })), { option: null, words: t(only ? 'lan.vote.no' : 'lan.vote.none') }];
  const answer = (option: number | null) => {
    audio.play('click');
    void session.order({ o: settles ? 'decide' : 'pick', option });
  };
  return (
    <section
      className="forge-ui f-panel anim-rise fixed left-1/2 z-[60] flex max-h-[60dvh] w-[min(27rem,calc(100vw-16px))] -translate-x-1/2 flex-col [--fw:16px]"
      style={{ top: 'calc(var(--safe-top) + 8px)' }}
      aria-label={t(`lan.vote.${vote.ask}`)}
      aria-live="polite"
      inert={!you}
    >
      <div className="scroll-y flex min-h-0 flex-col gap-1.5 px-4 pt-4 pb-4">
        <h2 className="f-title text-[1.05rem] leading-tight">
          {t(`lan.vote.${vote.ask}`)} {left !== null && <span className="f-num text-[#e8c27a]">{left}</span>}
        </h2>
        <p className="text-[0.82rem] text-[#cdbb98]">{t('lan.vote.asked', { name: nameOf(room, vote.by) })}</p>
        {answers.map(({ option, words }) => (
          <button key={String(option)} className={`f-choice flex min-h-11 items-center gap-2 px-3 py-1.5 text-left text-[0.92rem] leading-tight ${mine === option ? 'is-on' : ''}`} aria-pressed={mine === option} onClick={() => answer(option)}>
            <span className="min-w-0 flex-1">{words}</span>
            {room.players
              .filter((p) => room.here.includes(p.id) && vote.picks[p.id] === option)
              .map((p) => (
                <span key={p.id} title={p.name}>
                  <Dot {...p} size={20} />
                  <span className="sr-only">{p.name}</span>
                </span>
              ))}
          </button>
        ))}
        {settles && <p className="text-[0.82rem] text-[#e8c27a]">{t('lan.vote.decide')}</p>}
      </div>
    </section>
  );
}
