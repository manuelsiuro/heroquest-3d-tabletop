// Dev page of a table of several (dashboard: /dev/#/table): every device in a frame of its own, around a host
// that the dev server starts, with its tables in .devdata/lan (the players' own are elsewhere).
// ?screen=0 no shared screen, ?phones=3, ?whole=0 whole games, ?lang=fr: the browser's own language otherwise.
import { panel, query, readout } from './kit/page';
import { h } from './kit/dom';

const NAMES = ['Ana', 'Marc', 'Lou', 'Tess'];
const SIZE = { display: [1280, 720, 0.6], pad: [390, 800, 0.62], classic: [1100, 700, 0.5] } as const;
type Role = keyof typeof SIZE;

const count = (key: string, usual: number) => Math.max(0, Math.min(4, Number(query.get(key) ?? usual) || 0));
let screen = query.get('screen') !== '0';
let phones = count('phones', 3);
let whole = count('whole', 0);

const place = document.getElementById('room')!;
const server = (what: string) => fetch(`/__dev/lan/${what}`, { method: 'POST' });
interface State {
  code: string;
  open: string | null;
  devices: unknown[];
}
const desk = async <T = State>(what: string, body?: string): Promise<T | null> => {
  try {
    const res = await fetch(`/desk/${what}`, { method: what === 'state' ? 'GET' : 'POST', headers: { 'x-desk': '1' }, body });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
};
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** The host, started if it is not there, with a table open. */
async function ready(): Promise<State> {
  await server('start');
  for (;;) {
    const s = await desk('state');
    if (s?.open) return s;
    if (s) await desk('new', 'Dev');
    await pause(300);
  }
}

function seat(role: Role, name: string, n: number, code: string) {
  const [w, tall, scale] = SIZE[role];
  const at = `/?${new URLSearchParams({ lan: '', join: code, as: role, dev: String(n), ...(role === 'display' ? {} : { name }) })}`;
  const frame = h('iframe', { src: at, title: name, allow: 'autoplay; fullscreen' });
  Object.assign(frame.style, { width: `${w}px`, height: `${tall}px`, transform: `scale(${scale})` });
  const view = h('div', { class: 'view' }, frame);
  Object.assign(view.style, { width: `${w * scale}px`, height: `${tall * scale}px` });
  const button = (label: string, title: string, run: () => void) => {
    const b = h('button', { class: 'btn btn-sm', type: 'button', title }, label);
    b.onclick = run;
    return b;
  };
  let away = false;
  const off: HTMLButtonElement = button('Away', 'The device leaves, or comes back', () => {
    away = !away;
    frame.src = away ? 'about:blank' : at;
    off.classList.toggle('is-on', away);
  });
  return h('div', { class: 'seat' }, h('header', null, h('b', null, name), button('Reload', 'Loads the page again', () => frame.contentWindow!.location.reload()), off), view);
}

async function set() {
  const { code } = await ready();
  const phonesLeft = Math.min(phones, 4 - whole);
  place.replaceChildren(
    ...(screen ? [seat('display', 'Shared screen', 0, code)] : []),
    ...NAMES.slice(0, phonesLeft).map((name, i) => seat('pad', name, i + 1, code)),
    ...NAMES.slice(phonesLeft, phonesLeft + whole).map((name, i) => seat('classic', name, phonesLeft + i + 1, code)),
  );
}

const ui = panel('Table of several');
const who = ui.section('Around it');
who.switch('Shared screen', screen, (on) => {
  screen = on;
  query.set('screen', on ? null : 0);
  void set();
});
const number = (label: string, key: 'phones' | 'whole', now: number, put: (n: number) => void) =>
  who.slider(label, { min: 0, max: 4, step: 1, value: now }, (n) => {
    put(n);
    query.set(key, n);
    void set();
  });
number('Phones', 'phones', phones, (n) => (phones = n));
number('Whole games', 'whole', whole, (n) => (whole = n));
const more = ui.section('Company');
for (const n of [1, 2, 0]) more.button(n ? `${n} bot${n > 1 ? 's' : ''}` : 'No bots', () => void server(`bots/${n}`));
const table = ui.section('Host');
table.button('New table', async () => {
  await desk('new', 'Dev');
  await set();
});
table.button('Kill it', () => void server('kill'), { title: 'At once, as if the computer went off' });
table.button('Start it again', () => void server('start'));
table.button('Its page', () => void window.open('/?lan', '_blank'));

const info = readout();
setInterval(async () => {
  const s = await desk('state');
  info(s ? `host up · ${s.open ? `${s.devices.length} devices` : 'no table'}` : 'no host');
}, 1500);
void set();
