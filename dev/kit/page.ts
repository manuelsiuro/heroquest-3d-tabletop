// What every dev tool page builds its controls with: a floating control panel (sections of
// buttons, switches, selects and sliders), a readout line, and its URL parameters. Inside the
// dashboard, the page also reports its errors and parameter changes to it.
// Import it first in a page's script, so its error reporting is in place before anything runs.
import './theme.css';
import './page.css';
import { h, icon } from './dom';

/** Messages from a tool page to the dashboard around it. */
export type PageMessage = { source: typeof SOURCE } & ({ type: 'error'; message: string } | { type: 'params'; search: string });
const SOURCE = 'ashen-dev';
export const isPageMessage = (d: unknown): d is PageMessage => (d as PageMessage | null)?.source === SOURCE;

const embedded = window.parent !== window;
type Payload = PageMessage extends infer M ? (M extends PageMessage ? Omit<M, 'source'> : never) : never;
function tell(m: Payload) {
  if (embedded) parent.postMessage({ source: SOURCE, ...m }, location.origin);
}

if (embedded) {
  document.documentElement.classList.add('embedded');
  const text = (r: unknown) => (r instanceof Error ? `${r.name}: ${r.message}` : String(r));
  addEventListener('error', (e) => tell({ type: 'error', message: e.message || text(e.error) }));
  addEventListener('unhandledrejection', (e) => tell({ type: 'error', message: text(e.reason) }));
  const original = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    tell({ type: 'error', message: a.map(text).join(' ') });
    original(...a);
  };
}

// ---------------------------------------------------------------- URL parameters

const search = new URLSearchParams(location.search);
export const query = {
  get: (key: string) => search.get(key),
  /** A switch in the URL: `?rm=1`. */
  flag: (key: string) => search.get(key) === '1',
  /** Change a parameter without reloading, so a reload or a shared link keeps it. */
  set(key: string, value: string | number | boolean | null) {
    if (value === null || value === false) search.delete(key);
    else search.set(key, value === true ? '1' : String(value));
    const s = search.toString();
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
    tell({ type: 'params', search: location.search });
  },
};

// ---------------------------------------------------------------- control panel

export class Section {
  constructor(readonly el: HTMLElement) {}

  /** A button; with `toggle`, it stays pressed or not and `run` gets the new state. */
  button(label: string, run: (on: boolean) => void, opts: { toggle?: boolean; on?: boolean; title?: string } = {}) {
    const b = h('button', { class: 'btn btn-sm', title: opts.title, type: 'button' }, label);
    if (opts.toggle) {
      b.classList.toggle('is-on', !!opts.on);
      b.setAttribute('aria-pressed', String(!!opts.on));
    }
    b.onclick = () => {
      const on = opts.toggle ? !b.classList.contains('is-on') : true;
      if (opts.toggle) {
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      }
      run(on);
    };
    this.el.append(b);
    return b;
  }

  switch(label: string, value: boolean, onChange: (on: boolean) => void) {
    const input = h('input', { type: 'checkbox', checked: value, onchange: () => onChange(input.checked) });
    this.el.append(h('label', { class: 'switch dk-field' }, h('span', null, label), input));
    return input;
  }

  select<T extends string>(label: string, options: readonly T[], value: T, onChange: (v: T) => void) {
    const sel = h('select', { class: 'select', onchange: () => onChange(sel.value as T) });
    for (const o of options) sel.add(new Option(o, o, false, o === value));
    this.el.append(h('label', { class: 'dk-field' }, h('span', null, label), sel));
    return sel;
  }

  slider(label: string, r: { min: number; max: number; step: number; value: number }, onInput: (v: number) => void) {
    const out = h('span', { class: 'mono dk-value' }, String(r.value));
    const input = h('input', { type: 'range', min: r.min, max: r.max, step: r.step, value: r.value });
    input.oninput = () => {
      out.textContent = input.value;
      onInput(Number(input.value));
    };
    this.el.append(h('label', { class: 'dk-field dk-slider' }, h('span', null, label), input, out));
    return input;
  }

  note(text: string) {
    this.el.append(h('p', { class: 'dk-note' }, text));
  }
}

const COLLAPSED = `dev-panel-collapsed:${location.pathname}`;

/** The page's control panel (top left), collapsible; a filter field appears once it holds many buttons. */
export function panel(title: string) {
  const body = h('div', { class: 'dk-body' });
  const filter = h('input', { class: 'input dk-filter', type: 'search', placeholder: 'Filter controls', 'aria-label': 'Filter controls' });
  const toggle = h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: 'Hide or show the controls' }, icon('panel'));
  const root = h('aside', { class: 'dk-panel', 'aria-label': `${title} controls` }, h('header', { class: 'dk-head' }, h('span', { class: 'dk-title' }, title), toggle), filter, body);
  const collapse = (v: boolean) => {
    root.classList.toggle('collapsed', v);
    toggle.setAttribute('aria-expanded', String(!v));
    sessionStorage.setItem(COLLAPSED, v ? '1' : '');
  };
  toggle.onclick = () => collapse(!root.classList.contains('collapsed'));
  collapse(sessionStorage.getItem(COLLAPSED) === '1');
  filter.oninput = () => {
    const q = filter.value.trim().toLowerCase();
    for (const b of body.querySelectorAll<HTMLElement>('.btn')) b.hidden = !!q && !b.textContent!.toLowerCase().includes(q);
    for (const s of body.querySelectorAll<HTMLDetailsElement>('details')) {
      s.hidden = !!q && ![...s.querySelectorAll<HTMLElement>('.btn')].some((b) => !b.hidden);
      if (q) s.open = true;
    }
  };
  document.body.append(root);
  // shown once the page has added its controls
  requestAnimationFrame(() => (filter.hidden = body.querySelectorAll('.btn').length < 16));
  return {
    el: root,
    section(name: string, opts: { open?: boolean } = {}) {
      const row = h('div', { class: 'dk-row' });
      body.append(h('details', { class: 'dk-sec', open: opts.open ?? true }, h('summary', null, name), row));
      return new Section(row);
    },
  };
}

/** A line of figures (bottom right): frame rate, draw calls, what just happened. */
export function readout() {
  const el = h('output', { class: 'dk-readout mono', 'aria-live': 'off' });
  document.body.append(el);
  return (text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
}
