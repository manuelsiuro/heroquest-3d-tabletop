// The host's own page: which table is open, and how the others find it. Everything is asked of the host
// program (server/host.ts), which answers this computer only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isGameQuest } from '../../content/quests';
import type { RegionId } from '../../content/world/region';
import { audio } from '../../game/audio';
import { getLang, t } from '../../i18n';
import { Confirm } from '../components/Modal';
import { Icon } from '../forge/icons';
import { LAND_LOOK, landName } from '../lands';
import { questT } from '../text';
import type { LocaleText } from '../../scenario/pack';
import type { Role } from '../../table/protocol';
import { said } from '../scenario/words';
import { Field, INPUT, Page } from './parts';
import { Qr } from './Qr';

interface Summary {
  id: string;
  name: string;
  players: string[];
  region: RegionId | null;
  /** The scenario it is with. */
  tale: LocaleText | null;
  won: number;
  quest: string | null;
  savedAt: number;
  broken?: true;
}
export interface DeskState {
  code: string;
  addresses: string[];
  port: number;
  /** The program can be stopped from here. */
  quits: boolean;
  open: string | null;
  tables: Summary[];
  /** Those put here from files. */
  scenarios: Array<{ key: string; title: LocaleText }>;
  devices: Array<{ role: string; player: string | null }>;
}

/** Asks the host program; throws an i18n key. */
async function ask<T>(what: string, id = '', body?: string): Promise<T> {
  const res = await fetch(`/desk/${what}${id && `/${id}`}`, { method: what === 'state' ? 'GET' : 'POST', headers: { 'x-desk': '1' }, body });
  const out = (await res.json()) as T & { why?: string };
  if (!res.ok) throw out.why ?? 'lan.err.broken';
  return out;
}

/** The host's page is for its own computer; null: this is another. */
export async function deskState(): Promise<DeskState | null> {
  try {
    return await ask<DeskState>('state');
  } catch {
    return null;
  }
}

const SMALL = 'f-btn !min-h-11 !px-3 !text-[0.8rem]';

export function Desk({ first, onPlay }: { first: DeskState; onPlay(code: string, role: Role): void }) {
  const [s, setS] = useState(first);
  const [why, setWhy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gone, setGone] = useState<Summary | null>(null);
  const [quitting, setQuitting] = useState(false);
  /** The program has been stopped from here, or does not answer. */
  const [off, setOff] = useState<null | 'quit' | 'lost'>(null);
  const file = useRef<HTMLInputElement>(null);
  const packFile = useRef<HTMLInputElement>(null);
  const look = useCallback(async () => {
    const now = await deskState();
    if (now) setS(now);
    setOff((was) => (was === 'quit' ? was : now ? null : 'lost'));
  }, []);
  useEffect(() => {
    const tick = setInterval(() => void look(), 2000);
    return () => clearInterval(tick);
  }, [look]);
  const act = async (what: string, id?: string, body?: string) => {
    audio.play('select');
    setWhy(null);
    try {
      return await ask<{ id?: string }>(what, id, body);
    } catch (e) {
      setWhy(typeof e === 'string' ? e : 'lan.err.broken');
      return null;
    } finally {
      await look();
    }
  };
  const open = s.tables.find((x) => x.id === s.open);
  const called = (x: Summary) => x.name || (x.players.length ? t('lan.desk.unnamed', { names: x.players.join(', ') }) : t('lan.desk.empty'));
  if (off)
    return (
      <Page kicker={t('lan.kicker')} title={t('game.title')}>
        <p role="status">{t(`lan.desk.off.${off}`)}</p>
      </Page>
    );
  const urls = s.addresses.map((a) => `http://${a}:${s.port}/?join=${s.code}`);

  return (
    <>
      <Page
        kicker={t('lan.kicker')}
        title={t('lan.desk.title')}
        wide
        footer={
          open && (
            <>
              <button className={SMALL} onClick={() => void act('close')}>
                {t('lan.desk.close')}
              </button>
              <button className="f-btn !min-h-12 flex-1 sm:flex-none sm:px-6" onClick={() => onPlay(s.code, 'classic')}>
                {t('lan.desk.play')}
              </button>
              <button className="f-btn f-btn-ember !min-h-12 flex-1 sm:flex-none sm:px-6" onClick={() => onPlay(s.code, 'display')}>
                {t('lan.desk.show')}
              </button>
            </>
          )
        }
      >
        {why && (
          <p className="text-[#ffb894]" role="alert">
            {t(why)}
          </p>
        )}
        {open && (
          <section className="flex flex-wrap items-center gap-5">
            {urls.length > 0 && <Qr url={urls[0]} className="w-52 [@media(max-height:520px)]:w-36" />}
            <div className="flex min-w-0 flex-1 basis-64 flex-col gap-2">
              <h2 className="f-title text-[1.25rem]">{called(open)}</h2>
              {urls.length ? (
                <>
                  <p className="leading-snug text-[#e3d3b4]">
                    {t('lan.desk.scan')} {t('lan.desk.type')}
                  </p>
                  {urls.map((u, i) => (
                    <p key={u} className={`font-mono break-all select-all ${i ? 'text-[0.85rem] text-[#cdbb98]' : 'text-[1.1rem] text-[#ffdf9a]'}`}>
                      {u}
                    </p>
                  ))}
                </>
              ) : (
                <p className="text-[#ffb894]">{t('lan.desk.noNet')}</p>
              )}
              <p className="text-[0.9rem] text-[#cdbb98]" role="status">
                {t('lan.desk.devices', { n: s.devices.length })}
              </p>
              <p className="text-[0.84rem] leading-snug text-[#cdbb98]">
                {t('lan.desk.ways')} {t('lan.desk.keep')}
              </p>
              <details className="text-[0.88rem] leading-snug text-[#cdbb98]">
                <summary className="flex min-h-11 cursor-pointer items-center underline">{t('lan.desk.help')}</summary>
                <ul className="flex list-disc flex-col gap-1 pl-5">
                  <li>{t('lan.desk.help1')}</li>
                  <li>{t('lan.desk.help2')}</li>
                  <li>{t('lan.desk.help3')}</li>
                  <li>{t('lan.desk.help4')}</li>
                </ul>
              </details>
            </div>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h2 className="f-kicker">{t('lan.desk.tables')}</h2>
          {!s.tables.length && <p className="text-[#cdbb98] italic">{t('lan.desk.none')}</p>}
          <ul className="flex flex-col gap-1.5">
            {s.tables.map((x) => (
              <li key={x.id} className="f-socket flex flex-wrap items-center gap-2 px-3 py-2">
                <Icon name={x.region ? LAND_LOOK[x.region].icon : 'quill'} size={24} className="shrink-0 text-[#d9a35a]" />
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block truncate font-display leading-tight font-bold text-[#f0dcb4]">{x.broken ? t('lan.desk.broken') : called(x)}</span>
                  <span className="block text-[0.82rem] leading-snug text-[#cdbb98]">
                    {[x.region && landName(x.region), x.region && t('lan.desk.won', { n: x.won }), x.tale ? said(x.tale) : x.quest && isGameQuest(x.quest) && questT(x.quest, 'title'), x.savedAt && new Date(x.savedAt).toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' })].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {x.id === s.open ? (
                  <span className="px-2 text-[0.86rem] text-[#a8d08a]">{t('lan.desk.isOpen')}</span>
                ) : (
                  !x.broken && (
                    <button className={`${SMALL} f-btn-ember`} onClick={() => void act('open', x.id)}>
                      {t('lan.desk.open')}
                    </button>
                  )
                )}
                {!x.broken && x.region && (
                  <a className={`${SMALL} inline-flex items-center`} href={`/desk/export/${x.id}`} download>
                    {t('lan.desk.export')}
                  </a>
                )}
                <button className="f-ghost size-11" aria-label={t('lan.desk.delete')} title={t('lan.desk.delete')} onClick={() => setGone(x)}>
                  <Icon name="close" size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act('new', undefined, name.trim()).then((made) => made && setName(''));
          }}
        >
          <div className="min-w-0 flex-1 basis-52">
            <Field label={`${t('lan.desk.new')} · ${t('lan.desk.name')}`} id="lan-table-name">
              <input id="lan-table-name" className={INPUT} maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <button className="f-btn !min-h-11">{t('lan.desk.create')}</button>
          <button type="button" className="f-btn !min-h-11" onClick={() => file.current?.click()}>
            {t('lan.desk.import')}
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const made = await act('import', undefined, await f.text());
              if (made?.id) await act('open', made.id);
            }}
          />
        </form>
        <section className="flex flex-col gap-2">
          <h2 className="f-kicker">{t('lan.desk.packs')}</h2>
          <p className="text-[0.86rem] leading-snug text-[#cdbb98]">{t('lan.desk.packs.text')}</p>
          <ul className="flex flex-col gap-1.5">
            {s.scenarios.map((x) => (
              <li key={x.key} className="f-socket flex items-center gap-2 px-3 py-1">
                <Icon name="scroll" size={20} className="shrink-0 text-[#d9a35a]" />
                <span className="min-w-0 flex-1 font-display leading-tight font-bold break-words text-[#f0dcb4]">{said(x.title)}</span>
                <button className="f-ghost size-11" aria-label={t('scenario.remove')} title={t('scenario.remove')} onClick={() => void act('unscenario', x.key)}>
                  <Icon name="close" size={15} />
                </button>
              </li>
            ))}
          </ul>
          <button className="f-btn !min-h-11 self-start" onClick={() => packFile.current?.click()}>
            {t('scenario.import')}
          </button>
          <input
            ref={packFile}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) await act('scenario', undefined, await f.text());
            }}
          />
        </section>
        {s.quits && (
          <button className="f-btn !min-h-11 self-start" onClick={() => setQuitting(true)}>
            {t('lan.desk.quit')}
          </button>
        )}
      </Page>
      {quitting && (
        <Confirm
          title={t('lan.desk.quit')}
          text={t('lan.desk.quitConfirm')}
          yes={t('lan.desk.quit')}
          onNo={() => setQuitting(false)}
          onYes={() => {
            setQuitting(false);
            void act('quit').then((done) => done && setOff('quit'));
          }}
        />
      )}
      {gone && (
        <Confirm
          title={t('lan.desk.delete')}
          text={`${gone.broken ? '' : `${called(gone)}. `}${t('lan.desk.deleteConfirm')}`}
          yes={t('lan.desk.delete')}
          onNo={() => setGone(null)}
          onYes={() => {
            void act('remove', gone.id);
            setGone(null);
          }}
        />
      )}
    </>
  );
}
