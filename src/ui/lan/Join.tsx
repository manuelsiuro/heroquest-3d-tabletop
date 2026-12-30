// Sitting down at the table: as somebody new, or as one of its players come back.
import { useState } from 'react';
import type { LinkState } from '../../table/link';
import { COLOURS, type Colour } from '../../table/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { MOST_NAME, type Known } from '../../table/protocol';
import { MOST_PLAYERS } from '../../table/room';
import { Icon } from '../forge/icons';
import { COLOUR, Dot, Field, INPUT, Page } from './parts';
import type { LanSession } from './session';

export function Join({ session, link, onRole }: { session: LanSession; link: LinkState; /** To choose again what this device is. */ onRole(): void }) {
  const { known, room, waiting } = link;
  const [name, setName] = useState('');
  const taken = known.map((p) => p.colour);
  const free = COLOURS.filter((c) => !taken.includes(c));
  const [picked, setColour] = useState<Colour>(free[0]);
  const colour = free.includes(picked) ? picked : free[0];
  const [pin, setPin] = useState('');
  /** The player whose number is asked for. */
  const [as, setAs] = useState<Known | null>(null);
  const [theirs, setTheirs] = useState('');
  const full = known.length >= MOST_PLAYERS;

  const sit = () => {
    audio.play('select');
    session.link.say({ m: 'enter', name: name.trim(), colour, ...(pin ? { pin } : {}) });
  };
  const back = (p: Known, number?: string) => {
    audio.play('select');
    if (p.pin && number === undefined) {
      setTheirs('');
      return setAs(p);
    }
    session.link.say({ m: 'enter', as: p.id, ...(number ? { pin: number } : {}) });
  };

  return (
    <Page kicker={room?.name || t('lan.kicker')} title={t('lan.join.title')} onBack={onRole}>
      {waiting && (
        <p className="f-sheet px-4 py-3" role="status">
          {t('lan.join.wait')}
        </p>
      )}
      {known.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="f-kicker">{t('lan.join.back')}</h2>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {known.map((p) => (
              <li key={p.id}>
                <button className={`f-choice flex min-h-12 w-full items-center gap-2.5 px-3 py-1.5 text-left ${as?.id === p.id ? 'is-on' : ''}`} onClick={() => back(p)}>
                  <Dot {...p} away={!p.here} />
                  <span className="min-w-0 flex-1 truncate font-display font-bold text-[#f0dcb4]">{p.name}</span>
                  {p.here && <span className="text-[0.8rem] text-[#cdbb98]">{t('lan.join.here')}</span>}
                  {p.pin && <Icon name="lock" size={14} className="text-[#cdbb98]" />}
                </button>
              </li>
            ))}
          </ul>
          {as && (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                back(as, theirs);
              }}
            >
              <div className="min-w-0 flex-1">
                <Field label={t('lan.join.askPin', { name: as.name })} id="lan-their-pin">
                  <input id="lan-their-pin" className={INPUT} inputMode="numeric" autoComplete="off" maxLength={8} autoFocus value={theirs} onChange={(e) => setTheirs(e.target.value.replace(/\D/g, ''))} />
                </Field>
              </div>
              <button className="f-btn f-btn-ember !min-h-11">{t('lan.join.sit')}</button>
            </form>
          )}
        </section>
      )}
      {full ? (
        <p className="text-[#cdbb98]">{t('lan.err.full')}</p>
      ) : (
        <form
          className="flex flex-col gap-4 [@media(max-height:520px)]:gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            sit();
          }}
        >
          <Field label={t('lan.join.name')} id="lan-name">
            <input id="lan-name" className={INPUT} autoComplete="nickname" maxLength={MOST_NAME} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="f-kicker">{t('lan.join.colour')}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('lan.join.colour')}>
              {COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={c === colour}
                  aria-label={t(`lan.colour.${c}`)}
                  title={t(`lan.colour.${c}`)}
                  disabled={!free.includes(c)}
                  className="flex size-11 items-center justify-center rounded-full disabled:opacity-20"
                  style={{ boxShadow: c === colour ? `0 0 0 2px #140d08, 0 0 0 4px ${COLOUR[c]}` : undefined }}
                  onClick={() => setColour(c)}
                >
                  <span className="size-8 rounded-full" style={{ background: COLOUR[c] }} />
                </button>
              ))}
            </div>
          </div>
          <Field label={t('lan.join.pin')} note={t('lan.join.pinWhy')} id="lan-pin">
            <input id="lan-pin" className={INPUT} inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <button className="f-btn f-btn-ember !min-h-[3.25rem]" disabled={!name.trim()}>
            {t('lan.join.sit')}
          </button>
        </form>
      )}
    </Page>
  );
}
