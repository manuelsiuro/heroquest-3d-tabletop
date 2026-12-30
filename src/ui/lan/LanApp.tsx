// The game at a table of several (src/table/), on a page that the table's host serves: the host's own page
// on its computer, and a player's place at the table everywhere. The website never loads this.
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { regionIn } from '../../content/world/regions';
import { audio } from '../../game/audio';
import { useSettings } from '../../game/settings';
import { KEYS, readJSON, writeJSON } from '../../game/storage';
import { voice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import type { DeskState } from '../../table/desk';
import { ROLES, type Role } from '../../table/protocol';
import { headOf } from '../../table/seats';
import { useAudioUnlock, useHoverSound, useSettingsAtWork } from '../app/globalEffects';
import { DeviceIs, type Device } from '../components/device';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useTransient } from '../components/hooks';
import { ConfirmBar } from '../hud/ConfirmBar';
import { landScene } from '../lands';
import { SettingsPanel } from '../screens/Settings';
import { Corner } from './Chat';
import { Desk, deskState } from './Desk';
import { Join } from './Join';
import { Page } from './parts';
import { Play } from './Play';
import { RolePage } from './Role';
import { LanSession, type LanScreen } from './session';
import { TableScreen } from './Table';
import { VotePanel } from './VotePanel';
import { Lobby, useAddress, WallCorner } from './Wall';
import { nameOf } from './words';

const MenuBackdrop = lazy(() => import('../stage/MenuBackdrop').then((m) => ({ default: m.MenuBackdrop })));
/** What stands behind the pages: the menus' scene, but on a phone that draws no 3D. */
const Behind = ({ plain }: { plain?: boolean }) => (
  <>
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#3a1c0c_0%,#0b0a09_75%)]" aria-hidden="true" />
    {!plain && (
      <Suspense fallback={null}>
        <MenuBackdrop />
      </Suspense>
    )}
  </>
);

/** The screens that ask for no company of the table's own. */
const APART: ReadonlySet<LanScreen['id']> = new Set(['quest', 'results', 'daily', 'tales', 'prologue', 'epilogue', 'rest']);

const DEVICE: Record<Role, Device> = { classic: 'whole', pad: 'hand', display: 'wall' };

/** What this device remembers of its host: who it is there, and the table's word. */
interface Remembered {
  device?: string;
  code?: string;
  role?: Role;
}
/** (the dashboard's Table page has several devices in one browser: `&dev=2`) */
const KEY = import.meta.env.DEV ? `${KEYS.lan}${new URLSearchParams(location.search).get('dev') ?? ''}` : KEYS.lan;
const remembered = () => readJSON<Remembered>(KEY, {});
const remember = (r: Remembered) => writeJSON(KEY, { ...remembered(), ...r });

/** What the address asks this device to be (`&as=display`), else what it was last time. */
const roleOf = (): Role | null => {
  const asked = new URLSearchParams(location.search).get('as') ?? remembered().role;
  return ROLES.find((r) => r === asked) ?? null;
};

export function LanApp() {
  useLang();
  const [role, setRole] = useState<Role | null>(roleOf);
  const settings = useSettings();
  // (the music and the voices are the shared screen's: in the same room, once is enough)
  useSettingsAtWork(role === 'pad' ? { ...settings, music: 0, voice: 0 } : settings);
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
          role ? (
            <DeviceIs value={DEVICE[role]}>
              <Seat key={role} role={role} code={code} onDesk={desk ? () => setCode(null) : undefined} onRole={() => setRole(null)} />
            </DeviceIs>
          ) : (
            <>
              <Behind plain />
              <RolePage
                now={remembered().role ?? null}
                onPick={(r) => {
                  remember({ role: r });
                  setRole(r);
                }}
                onBack={desk ? () => setCode(null) : undefined}
              />
            </>
          )
        ) : (
          <>
            <Behind />
            {desk && (
              <Desk
                first={desk}
                onPlay={(word, as) => {
                  remember({ role: as });
                  setRole(as);
                  setCode(word);
                }}
              />
            )}
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}

function openSession(code: string, role: Role): LanSession {
  const { protocol, host } = location;
  remember({ code });
  return new LanSession({ url: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/table`, code, role, device: remembered().device, keep: (device) => remember({ device }) });
}

interface Ways {
  /** Back to the host's page (none: this is not its computer). */
  onDesk?(): void;
  /** To choose again what this device is. */
  onRole(): void;
}

function Seat({ code, role, ...ways }: Ways & { code: string; role: Role }) {
  const [session, setSession] = useState<LanSession | null>(null);
  useEffect(() => {
    const s = openSession(code, role);
    setSession(s);
    // (a phone that wakes up, or finds its network again)
    const wake = () => (document.visibilityState === 'visible' ? s.link.wake() : s.unseen());
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    addEventListener('pageshow', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      removeEventListener('pageshow', wake);
      s.close();
    };
  }, [code, role]);
  return session && <AtTable session={session} code={code} {...ways} />;
}

function AtTable({ session, code, onDesk, onRole }: Ways & { session: LanSession; code: string }) {
  const wall = session.role === 'display';
  const view = useSyncExternalStore(session.listen, session.look);
  const { link, screen, campaign, note } = view;
  const { room, you, line } = link;
  const [words, setWords] = useTransient<string>((w) => Math.max(3200, w.length * 65));
  useEffect(() => setWords(note?.words ?? null), [note, setWords]);
  const [marking, setMarking] = useState(false);
  const [settings, setSettings] = useState(false);
  const url = useAddress(code);
  useWall(wall);
  useEffect(() => {
    setMarking(false);
    return voice.stop;
  }, [screen.id]);

  const onMap = screen.id === 'vale' || screen.id === 'ending';
  const inQuest = screen.id === 'quest' || screen.id === 'results' || screen.id === 'descend';
  const atTable = screen.id === 'table' || (!campaign && !APART.has(screen.id));
  const land = campaign ? regionIn(campaign).id : undefined;
  useEffect(() => {
    if (!inQuest) audio.setScene(onMap ? landScene(land) : 'title');
  }, [inQuest, onMap, land]);

  // (and its players sit down by themselves: `&name=Ana`)
  const sits = import.meta.env.DEV && !you && !wall && line === 'open' && room ? room.id : null;
  useEffect(() => {
    const name = import.meta.env.DEV && sits && new URLSearchParams(location.search).get('name');
    const old = name && link.known.find((p) => p.name === name);
    if (name) session.link.say(old ? { m: 'enter', as: old.id } : { m: 'enter', name });
  }, [sits]);

  // (a shared screen has a place at the table, and nobody in it)
  const seated = Boolean(room && (you || wall));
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
  else if (wall && atTable) page = <Lobby room={room} url={url} />;
  else if (!you && !wall) page = <Join session={session} link={link} onRole={onRole} />;
  else if (atTable) page = <TableScreen session={session} room={room} you={you!} onRole={onRole} />;
  else page = <Play session={session} view={view} room={room} you={you ?? ''} marking={marking} onMarked={() => setMarking(false)} />;

  const knock = you && room && headOf(room!) === you ? link.knocks[0] : undefined;
  return (
    <>
      {screen.id !== 'quest' && !(seated && onMap) && <Behind plain={session.role === 'pad'} />}
      <div key={seated ? screen.id : 'out'} className={`anim-screen absolute inset-0 ${wall ? 'lan-wall' : ''}`} inert={wall && seated}>
        {page}
      </div>
      {seated && (
        <>
          {wall ? (
            <WallCorner key={room!.id} room={room!} url={url} up={atTable ? 'table' : screen.id} onSettings={() => setSettings(true)} onLeave={onDesk ?? onRole} />
          ) : (
            <Corner key={room!.id} session={session} room={room!} you={you!} up={screen.id} onMark={screen.id === 'quest' ? () => setMarking(true) : undefined} />
          )}
          {room!.vote && <VotePanel key={room!.vote.since} session={session} room={room!} vote={room!.vote} you={you ?? ''} />}
          {settings && (
            <div data-own>
              <SettingsPanel onClose={() => setSettings(false)} />
            </div>
          )}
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

/** On a shared screen the words are larger, and a key pressed by chance does nothing to the game. */
function useWall(on: boolean) {
  useEffect(() => {
    if (!on) return;
    document.documentElement.dataset.wall = '';
    const hold = (e: KeyboardEvent) => {
      if (!(e.target as Element).closest?.('[data-own],[role=dialog]')) e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', hold, true);
    return () => {
      delete document.documentElement.dataset.wall;
      window.removeEventListener('keydown', hold, true);
    };
  }, [on]);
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
