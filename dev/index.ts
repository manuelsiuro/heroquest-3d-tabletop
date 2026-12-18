// The dev dashboard (/dev/ on the dev server): every dev tool in one place, each in its own frame
// so its 3D and audio state never mixes with another's. Routes: #/<tool>?<its parameters>.
import './kit/theme.css';
import './dashboard.css';
import '@fontsource/cinzel/700.css';
import { CHECKS, loadResults } from './kit/checks';
import { ago, h, icon } from './kit/dom';
import { isPageMessage } from './kit/page';
import { TOOLS, toolById, VIEWPORTS, type Tool, type Viewport } from './kit/tools';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const nav = $('#nav');
const search = $<HTMLInputElement>('#search');
const bar = $('#bar');
const stage = $('#stage');

let current: { tool: Tool; search: string } | null = null;
let frame: HTMLIFrameElement | null = null;
let errors: string[] = [];

// ---------------------------------------------------------------- routing

function parseHash(): { tool: Tool | undefined; search: string } {
  const m = location.hash.match(/^#\/([\w-]+)(\?.*)?$/);
  return { tool: m ? toolById(m[1]) : undefined, search: m?.[2] ?? '' };
}

function route() {
  const { tool, search: s } = parseHash();
  if (tool && current?.tool === tool && current.search === s) return;
  current = tool ? { tool, search: s } : null;
  for (const a of nav.querySelectorAll('a')) a.toggleAttribute('aria-current', a.dataset.id === (tool?.id ?? 'home'));
  document.title = `${tool ? tool.title : 'Overview'} · Ashen Vaults dev`;
  if (tool) openTool(tool, s);
  else overview();
}

const go = (id: string, s = '') => {
  location.hash = id === 'home' ? '' : `#/${id}${s}`;
};

// ---------------------------------------------------------------- sidebar

function sidebar() {
  const groups = [...new Set(TOOLS.map((t) => t.group))];
  const link = (id: string, title: string, ic: Parameters<typeof icon>[0]) =>
    h('a', { href: id === 'home' ? '#' : `#/${id}`, dataset: { id }, title }, icon(ic), h('span', { class: 'label' }, title), id === 'checks' ? h('span', { class: 'nav-badge', id: 'checks-badge' }) : null);
  nav.replaceChildren(
    h('div', { class: 'nav-group' }, link('home', 'Overview', 'home')),
    ...groups.map((g) => h('div', { class: 'nav-group', dataset: { group: g } }, h('div', { class: 'nav-title' }, g), ...TOOLS.filter((t) => t.group === g).map((t) => link(t.id, t.title, t.icon)))),
  );
  checksBadge();
}

function filterNav() {
  const q = search.value.trim().toLowerCase();
  for (const a of nav.querySelectorAll<HTMLElement>('a')) {
    const t = toolById(a.dataset.id!);
    a.hidden = !!q && !(t ? `${t.title} ${t.summary} ${t.group}` : 'overview').toLowerCase().includes(q);
  }
  for (const g of nav.querySelectorAll<HTMLElement>('.nav-group[data-group]')) g.hidden = ![...g.querySelectorAll('a')].some((a) => !a.hidden);
}

/** Failed checks, on the Checks link. */
function checksBadge() {
  const res = loadResults();
  const fails = CHECKS.filter((c) => res[c.id]?.status === 'fail').length;
  const el = document.getElementById('checks-badge');
  if (!el) return;
  el.textContent = fails ? String(fails) : '';
  el.title = fails ? `${fails} failed` : '';
}

// ---------------------------------------------------------------- overview

function overview() {
  frame = null;
  bar.replaceChildren(h('div', { class: 'bar-title' }, icon('home'), h('div', null, h('div', { class: 'bar-name' }, 'Overview'))));
  const res = loadResults();
  const ran = CHECKS.filter((c) => res[c.id]);
  const last = Math.max(0, ...ran.map((c) => res[c.id].at));
  const counts = { pass: 0, fail: 0, warn: 0 };
  for (const c of ran) counts[res[c.id].status]++;

  const checkList = h(
    'ul',
    { class: 'ov-checks' },
    ...CHECKS.map((c) => {
      const r = res[c.id];
      return h(
        'li',
        { dataset: { status: r?.status ?? 'idle' } },
        h('a', { href: `#/checks`, title: c.about }, h('span', { class: 'ov-dot' }), h('span', { class: 'ov-check-name' }, c.title), h('span', { class: 'ov-check-sum' }, r ? r.summary : 'Not run yet')),
      );
    }),
  );

  const cards = [...new Set(TOOLS.map((t) => t.group))].map((g) =>
    h(
      'section',
      { class: 'ov-group' },
      h('h2', null, g),
      h(
        'div',
        { class: 'ov-grid' },
        ...TOOLS.filter((t) => t.group === g).map((t) =>
          h(
            'a',
            { class: 'ov-card', href: `#/${t.id}` },
            h('span', { class: 'ov-icon' }, icon(t.icon)),
            h('span', { class: 'ov-card-title' }, t.title),
            h('span', { class: 'ov-card-text' }, t.summary),
            t.handles ? h('span', { class: 'ov-handles' }, ...t.handles.map((x) => h('code', null, x))) : null,
          ),
        ),
      ),
    ),
  );

  stage.replaceChildren(
    h(
      'div',
      { class: 'ov' },
      h(
        'header',
        { class: 'ov-hero' },
        h('div', null, h('h1', null, 'Dev dashboard'), h('p', null, 'Previews of every 3D model, effect and sound of the game, and the checks that prove a change is safe. Each tool runs in its own frame; ', icon('external'), ' opens one on its own.')),
        h(
          'div',
          { class: 'ov-actions' },
          h('a', { class: 'btn btn-primary', href: '#/checks?run=quick' }, icon('play'), 'Run quick checks'),
          h('a', { class: 'btn', href: '#/game' }, icon('game'), 'Open the game'),
        ),
      ),
      h(
        'section',
        { class: 'ov-panel' },
        h(
          'div',
          { class: 'ov-panel-head' },
          h('h2', null, 'Checks'),
          h('div', { class: 'ov-counts' }, ...(['fail', 'warn', 'pass'] as const).filter((k) => counts[k]).map((k) => h('span', { class: `badge ${k}` }, `${counts[k]} ${k === 'pass' ? 'passed' : k === 'fail' ? 'failed' : 'to look at'}`)), ran.length < CHECKS.length ? h('span', { class: 'badge idle' }, `${CHECKS.length - ran.length} not run`) : null),
          h('span', { class: 'ov-last' }, last ? `last run ${ago(last)}` : 'never run'),
        ),
        checkList,
      ),
      ...cards,
      h('p', { class: 'ov-foot' }, 'Keys: ', h('kbd', null, '/'), ' search the tools, ', h('kbd', null, 'Alt'), ' ', h('kbd', null, '↑'), h('kbd', null, '↓'), ' previous or next tool. In the browser console, pick a tool’s frame (the context menu at the top of the Console) to reach its handles.'),
    ),
  );
}

// ---------------------------------------------------------------- a tool in its frame

const VP_KEY = (id: string) => `ashen-dev.viewport.${id}`;
const viewportOf = (t: Tool): Viewport => (t.doc ? 'fill' : ((localStorage.getItem(VP_KEY(t.id)) as Viewport | null) ?? t.viewport ?? 'fill'));

function openTool(tool: Tool, s: string) {
  errors = [];
  const src = tool.path + s;
  const errBtn = h('button', { class: 'btn btn-ghost bar-errors', type: 'button', hidden: true, title: 'Errors from this tool' }, icon('alert'), h('span'));
  const errList = h('div', { class: 'err-pop', hidden: true, role: 'dialog', 'aria-label': 'Errors' });
  errBtn.onclick = () => (errList.hidden = !errList.hidden);
  const vp = viewportOf(tool);
  const seg = h(
    'div',
    { class: 'seg', role: 'radiogroup', 'aria-label': 'Frame size' },
    ...(Object.keys(VIEWPORTS) as Viewport[]).map((k) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          'aria-checked': String(k === vp),
          title: k === 'fill' ? 'Fill the pane' : `${VIEWPORTS[k].label} px`,
          onclick: () => {
            localStorage.setItem(VP_KEY(tool.id), k);
            for (const b of seg.children) b.setAttribute('aria-checked', String(b === seg.children[Object.keys(VIEWPORTS).indexOf(k)]));
            layout(k);
          },
        },
        VIEWPORTS[k].label,
      ),
    ),
  );
  const copy = h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: 'Copy a link to this tool' }, icon('link'));
  copy.onclick = async () => {
    await navigator.clipboard?.writeText(location.href).catch(() => {});
    copy.classList.add('done');
    setTimeout(() => copy.classList.remove('done'), 1200);
  };
  bar.replaceChildren(
    h('div', { class: 'bar-title' }, icon(tool.icon), h('div', null, h('div', { class: 'bar-name' }, tool.title), h('div', { class: 'bar-sub', title: tool.summary }, tool.summary))),
    h(
      'div',
      { class: 'bar-tools' },
      tool.doc ? null : seg,
      errBtn,
      errList,
      h('button', { class: 'btn btn-ghost btn-icon', type: 'button', title: 'Reload the tool', onclick: () => frame?.contentWindow?.location.reload() }, icon('reload')),
      copy,
      h('a', { class: 'btn btn-ghost btn-icon', href: src, target: '_blank', rel: 'noopener', title: 'Open on its own' }, icon('external')),
    ),
  );

  const showErrors = () => {
    errBtn.hidden = !errors.length;
    errBtn.querySelector('span')!.textContent = String(errors.length);
    errList.replaceChildren(
      h('div', { class: 'err-head' }, h('b', null, `${errors.length} error${errors.length === 1 ? '' : 's'}`), h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => ((errors = []), showErrors(), (errList.hidden = true)) }, 'Clear')),
      ...errors.slice(-30).map((e) => h('pre', null, e)),
    );
  };
  onFrameError = (m) => {
    errors.push(m);
    showErrors();
  };

  frame = h('iframe', { src, title: tool.title, allow: 'autoplay; clipboard-write' });
  const label = h('div', { class: 'device-label' });
  const device = h('div', { class: 'device' }, frame);
  const host = h('div', { class: 'frame-host' }, device, label);
  stage.replaceChildren(host);

  // the game has no dev kit: listen to its errors from here
  if (tool.id === 'game')
    frame.addEventListener('load', () => {
      const w = frame?.contentWindow as (Window & typeof globalThis) | null;
      if (!w) return;
      w.addEventListener('error', (e) => onFrameError(e.message));
      w.addEventListener('unhandledrejection', (e) => onFrameError(String((e.reason as Error)?.message ?? e.reason)));
      const ce = w.console.error.bind(w.console);
      w.console.error = (...a: unknown[]) => {
        onFrameError(a.map(String).join(' '));
        ce(...a);
      };
    });

  let size: Viewport = vp;
  const fit = () => {
    const v = VIEWPORTS[size];
    host.classList.toggle('fill', size === 'fill');
    if (size === 'fill') {
      device.style.cssText = '';
      frame!.style.cssText = '';
      label.textContent = '';
      return;
    }
    const pad = 48;
    const k = Math.min(1, (host.clientWidth - pad) / v.w, (host.clientHeight - pad - 20) / v.h);
    frame!.style.cssText = `width:${v.w}px;height:${v.h}px;transform:scale(${k})`;
    device.style.cssText = `width:${v.w * k}px;height:${v.h * k}px`;
    label.textContent = `${v.label}${k < 1 ? ` · ${Math.round(k * 100)} %` : ''}`;
  };
  const layout = (v: Viewport) => {
    size = v;
    fit();
  };
  new ResizeObserver(fit).observe(host);
  layout(vp);
}

let onFrameError: (message: string) => void = () => {};

addEventListener('message', (e) => {
  if (e.origin !== location.origin || !isPageMessage(e.data) || e.source !== frame?.contentWindow) return;
  if (e.data.type === 'error') onFrameError(e.data.message);
  else if (e.data.type === 'params' && current) {
    // the tool changed its parameters: keep them in the address, so a reload or a link keeps them
    current.search = e.data.search;
    history.replaceState(null, '', `#/${current.tool.id}${e.data.search}`);
  }
});

// ---------------------------------------------------------------- keys

addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
  if (e.key === '/' && !typing) {
    e.preventDefault();
    search.focus();
    search.select();
  } else if (e.key === 'Escape' && e.target === search) {
    search.value = '';
    filterNav();
    search.blur();
  } else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const ids = ['home', ...TOOLS.map((t) => t.id)];
    const i = ids.indexOf(current?.tool.id ?? 'home');
    go(ids[(i + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length]);
  } else if (e.key === 'Enter' && e.target === search) {
    const first = nav.querySelector<HTMLAnchorElement>('a:not([hidden])');
    if (first) go(first.dataset.id!);
  }
});

// ---------------------------------------------------------------- start

$('#version').textContent = `v${__APP_VERSION__}`;
search.addEventListener('input', filterNav);
sidebar();
// results written by the Checks page (in its frame or another tab)
addEventListener('storage', (e) => {
  if (e.key?.startsWith('ashen-dev.checks')) {
    checksBadge();
    if (!current) overview();
  }
});
addEventListener('hashchange', route);
route();
