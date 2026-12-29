// The game at a table of several (src/table/), on a page that the table's host serves: the host's own page
// on its computer, and a player's place at the table everywhere. The website never loads this.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { regionIn } from '../../content/world/regions';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { KEYS, readJSON, writeJSON } from '../../game/storage';
import { voice } from '../../game/voice';
import { t, useLang } from '../../i18n';
import { headOf } from '../../table/seats';
import { useAudioUnlock, useHoverSound, useSettingsAtWork } from '../app/globalEffects';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useTransient } from '../components/hooks';
import { ConfirmBar } from '../hud/ConfirmBar';
import { landScene } from '../lands';
import { MenuBackdrop } from '../stage/MenuBackdrop';
import { Corner } from './Chat';
import { Desk, deskState, type DeskState } from './Desk';
import { Join } from './Join';
import { Page } from './parts';
import { Play } from './Play';
import { LanSession } from './session';
import { TableScreen } from './Table';
import { VotePanel } from './VotePanel';
import { nameOf } from './words';

/** What this device remembers of its host: who it is there, and the table's word. */
interface Remembered {
  device?: string;
  code?: string;
}
const remembered = () => readJSON<Remembered>(KEYS.lan, {});
const remember = (r: Remembered) => writeJSON(KEYS.lan, { ...remembered(), ...r });

export function LanApp() {
  useLang();
  useSettingsAtWork(useSettings());
  useHoverSound();
  useAudioUnlock();
  /** The table's word: from the address the host shows. */
  const [code, setCode] = useState<string | null>(() => new URLSearchParams(location.search).get('join'));
  /** The host's page (undefined: not known yet whether this is its computer). */
  const [desk, setDesk] = useState<DeskState | null | undefined>(code === null ? undefined : null);
  useEffect(() => {
    if (code === null)
      void deskState().then((s) => {
        setDesk(s);
        if (!s) setCode(remembered().code ?? '');
      });
  }, [code]);
  return (
    <ErrorBoundary onReset={() => location.reload()}>
      <div className="relative h-full w-full bg-ink">
        {code !== null ? (
          <Seat code={code} onDesk={desk ? () => setCode(null) : undefined} />
        ) : (
          <>
            <MenuBackdrop />
            {desk && <Desk first={desk} onPlay={setCode} />}
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}

function openSession(code: string): LanSession {
  const { protocol, host } = location;
  remember({ code });
  return new LanSession({ url: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/table`, code, device: remembered().device, keep: (device) => remember({ device }) });
}

function Seat({ code, onDesk }: { code: string; onDesk?(): void }) {
  const [session, setSession] = useState<LanSession | null>(null);
  useEffect(() => {
    const s = openSession(code);
    setSession(s);
    // (a phone that wakes up, or finds its network again)
    const wake = () => document.visibilityState === 'visible' && s.link.wake();
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    addEventListener('pageshow', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      removeEventListener('pageshow', wake);
      s.close();
    };
  }, [code]);
  return session && <AtTable session={session} onDesk={onDesk} />;
}

function AtTable({ session, onDesk }: { session: LanSession; onDesk?(): void }) {
  const view = useSyncExternalStore(session.listen, session.look);
  const { link, screen, campaign, note } = view;
  const { room, you, line } = link;
  const [words, setWords] = useTransient<string>((w) => Math.max(3200, w.length * 65));
  useEffect(() => setWords(note?.words ?? null), [note, setWords]);
  const [marking, setMarking] = useState(false);
  useEffect(() => {
    setMarking(false);
    return voice.stop;
  }, [screen.id]);

  const onMap = screen.id === 'vale' || screen.id === 'ending';
  const inQuest = screen.id === 'quest' || screen.id === 'results';
  const land = campaign ? regionIn(campaign).id : undefined;
  useEffect(() => {
    if (!inQuest) audio.setScene(onMap ? landScene(land) : 'title');
  }, [inQuest, onMap, land]);

  const seated = Boolean(room && you);
  let page;
  if (line === 'closed')
    page = (
      <Page kicker={t('lan.kicker')} title={t('game.title')} footer={<button className="f-btn f-btn-ember" onClick={() => location.reload()}>{t('lan.reload')}</button>}>
        <p>{t(`lan.closed.${link.why ?? 'closed'}`)}</p>
      </Page>
    );
  else if (line === 'joining' || (line === 'lost' && !room))
    page = (
      <Page kicker={t('lan.kicker')} title={t('game.title')} onBack={onDesk}>
        <p role="status">{t('lan.joining')}</p>
      </Page>
    );
  else if (!room)
    page = (
      <Page kicker={t('lan.kicker')} title={t('lan.noTable')} onBack={onDesk}>
        <p role="status">{t('lan.noTable.text')}</p>
      </Page>
    );
  else if (!you) page = <Join session={session} link={link} />;
  else if (screen.id === 'table' || !campaign) page = <TableScreen session={session} room={room} you={you} />;
  else page = <Play session={session} view={view} room={room} you={you} marking={marking} onMarked={() => setMarking(false)} />;

  const knock = seated && headOf(room!) === you ? link.knocks[0] : undefined;
  return (
    <>
      {screen.id !== 'quest' && !(seated && onMap) && <MenuBackdrop />}
      <div key={seated ? screen.id : 'out'} className="anim-screen absolute inset-0">
        {page}
      </div>
      {seated && (
        <>
          <Corner key={room!.id} session={session} room={room!} you={you!} up={screen.id} onMark={screen.id === 'quest' ? () => setMarking(true) : undefined} />
          {room!.vote && <VotePanel key={room!.vote.since} session={session} room={room!} vote={room!.vote} you={you!} />}
        </>
      )}
      {knock && (
        <div className="fixed inset-0 z-[62] bg-black/50">
          <ConfirmBar
            text={t('lan.knock', { name: nameOf(room!, knock.as) })}
            yes={t('lan.knock.yes')}
            no={t('lan.knock.no')}
            onYes={() => session.link.say({ m: 'admit', knock: knock.knock, yes: true })}
            onNo={() => session.link.say({ m: 'admit', knock: knock.knock, yes: false })}
          />
        </div>
      )}
      {marking && <Strip>{t('lan.chat.marking')}</Strip>}
      {line === 'lost' && room ? <Strip alert>{t('lan.lost')}</Strip> : words && !marking && <Strip>{words}</Strip>}
    </>
  );
}

/** A line at the top of the screen, over whatever is up. */
const Strip = ({ alert, children }: { alert?: boolean; children: string }) => (
  <p
    className={`forge-ui f-plate anim-rise pointer-events-none fixed left-1/2 z-[61] w-max max-w-[min(34rem,calc(100vw-24px))] -translate-x-1/2 px-4 py-2 text-center text-[0.95rem] ${alert ? 'text-[#ffb894]' : 'text-[#f0dcb4]'}`}
    style={{ top: 'calc(var(--safe-top) + 74px)' }}
    role={alert ? 'alert' : 'status'}
  >
    {children}
  </p>
);
