// The Checks page (dashboard: /dev/#/checks; `?run=quick` or `?run=all` starts a run on load).
// The checks themselves are in kit/checks.ts.
import { query } from './kit/page';
import './checks.css';
import { CHECKS, loadResults, saveResult, type Check, type Detail, type Result, type Status } from './kit/checks';
import { ago, duration, h, icon } from './kit/dom';

const LABEL: Record<Status | 'running' | 'idle', string> = { pass: 'Passed', fail: 'Failed', warn: 'Look', running: 'Running', idle: 'Not run' };

interface Row {
  check: Check;
  el: HTMLElement;
  render(r: Result | null): void;
  running(on: boolean): void;
  live: { bar: HTMLElement; text: HTMLElement; stage: HTMLElement; log: HTMLElement };
  open(v: boolean): void;
}

const rows = new Map<string, Row>();
let controller: AbortController | null = null;

function detail(d: Detail): HTMLElement {
  if (d.kind === 'table')
    return h(
      'div',
      { class: 'dk-scroll-x' },
      h('table', { class: 'table' }, h('tr', null, ...d.head.map((x) => h('th', null, x))), ...d.rows.map((r) => h('tr', null, ...r.map((x) => h('td', null, x))))),
    );
  if (d.kind === 'findings')
    return h(
      'div',
      { class: 'ck-findings' },
      ...d.groups.map((g) => h('section', null, h('h4', null, h('span', { class: `badge ${g.status}` }, LABEL[g.status]), g.title), h('ul', null, ...g.items.map((i) => h('li', null, i))))),
    );
  // effects shots: before, after, and where they differ
  const grid = h('div', { class: 'ck-shots' });
  for (const it of d.items.slice(0, 60)) {
    const base = `/__dev/fx/baseline/${it.name}`;
    const now = `/__dev/fx/current/${it.name}`;
    const cap = it.missing ? `no ${it.missing === 'baseline' ? 'baseline' : 'shot now'}` : `${it.px.toLocaleString()} px differ, up to ${it.max}`;
    const diff = h('canvas', { class: 'ck-diff', width: 200, height: 125, title: 'Where they differ' });
    if (!it.missing) void drawDiff(diff, base, now);
    grid.append(
      h(
        'figure',
        null,
        h('div', { class: 'ck-pair' }, it.missing === 'baseline' ? h('span', { class: 'ck-none' }, 'none') : h('img', { src: base, alt: 'baseline', loading: 'lazy' }), it.missing === 'current' ? h('span', { class: 'ck-none' }, 'none') : h('img', { src: now, alt: 'now', loading: 'lazy' }), it.missing ? null : diff),
        h('figcaption', null, h('b', null, it.name.replace('.png', '')), ' · ', cap),
      ),
    );
  }
  const more = d.items.length > 60 ? h('p', null, `…and ${d.items.length - 60} more.`) : null;
  return h('div', null, h('p', { class: 'ck-legend' }, 'Baseline, now, and where they differ (bright = far apart).'), grid, more);
}

async function drawDiff(c: HTMLCanvasElement, a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map((u) => fetch(u, { cache: 'no-store' }).then((r) => r.blob()).then((bl) => createImageBitmap(bl))));
  const w = x.width;
  const hh = x.height;
  const read = (bmp: ImageBitmap) => {
    const o = new OffscreenCanvas(w, hh).getContext('2d')!;
    o.drawImage(bmp, 0, 0);
    return o.getImageData(0, 0, w, hh).data;
  };
  const p = read(x);
  const q = read(y);
  const out = new ImageData(w, hh);
  for (let i = 0; i < p.length; i += 4) {
    const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
    const v = d > 2 ? Math.min(255, 60 + d * 3) : 0;
    out.data.set([v, v * 0.45, v * 0.15, 255], i);
  }
  const o = new OffscreenCanvas(w, hh);
  o.getContext('2d')!.putImageData(out, 0, 0);
  c.getContext('2d')!.drawImage(o, 0, 0, c.width, c.height);
}

function makeRow(check: Check): Row {
  const dot = h('span', { class: 'ck-dot' });
  const summary = h('div', { class: 'ck-summary' });
  const meta = h('div', { class: 'ck-meta' });
  const run = h('button', { class: 'btn btn-sm', type: 'button', onclick: () => void runChecks([check]) }, icon('play'), 'Run');
  const more = h('button', { class: 'btn btn-ghost btn-icon ck-more', type: 'button', 'aria-label': `Details of ${check.title}`, 'aria-expanded': 'false' }, icon('chevron'));
  const bar = h('div', { class: 'ck-bar' }, h('i'));
  const text = h('div', { class: 'ck-progress' });
  const stage = h('div', { class: 'ck-stage' });
  const log = h('pre', { class: 'ck-log' });
  const live = h('div', { class: 'ck-live', hidden: true }, bar, text, stage);
  const body = h('div', { class: 'ck-body', hidden: true });
  const el = h(
    'article',
    { class: 'ck-row', id: `check-${check.id}` },
    h(
      'div',
      { class: 'ck-head' },
      dot,
      h('div', { class: 'ck-text' }, h('div', { class: 'ck-title' }, check.title, check.slow ? h('span', { class: 'ck-tag' }, 'slow') : null), summary),
      meta,
      run,
      more,
    ),
    check.options ? h('div', { class: 'ck-options' }, check.options()) : null,
    live,
    body,
  );
  const open = (v: boolean) => {
    body.hidden = !v;
    more.setAttribute('aria-expanded', String(v));
    el.classList.toggle('open', v);
  };
  more.onclick = () => open(!el.classList.contains('open'));
  const row: Row = {
    check,
    el,
    live: { bar, text, stage, log },
    open,
    running(on) {
      el.dataset.status = on ? 'running' : (el.dataset.last ?? 'idle');
      run.disabled = on;
      live.hidden = !on;
      if (on) {
        summary.textContent = 'Running…';
        meta.textContent = '';
        bar.style.setProperty('--p', '0');
        bar.classList.add('busy');
        text.textContent = '';
        log.textContent = '';
        body.replaceChildren(h('h4', null, 'Output'), log);
      }
    },
    render(r) {
      const st = r?.status ?? 'idle';
      el.dataset.status = st;
      el.dataset.last = st;
      dot.title = LABEL[st];
      summary.textContent = r ? r.summary : check.about;
      summary.className = `ck-summary ${r ? st : 'idle'}`;
      meta.replaceChildren(...(r ? [h('span', null, duration(r.ms)), h('span', null, ago(r.at))] : []));
      meta.title = r ? new Date(r.at).toLocaleString() : '';
      const parts: Node[] = [h('p', { class: 'ck-about' }, check.about)];
      if (r?.candidate && check.saveBaseline) {
        const keep = h('button', { class: 'btn btn-sm btn-primary', type: 'button' }, r.status === 'warn' ? 'Keep this run as the baseline' : 'Accept this run as the new baseline');
        keep.onclick = async () => {
          keep.disabled = true;
          try {
            await check.saveBaseline!(r.candidate!);
            const next: Result = { ...r, status: 'pass', summary: 'Baseline saved from this run', candidate: undefined, details: undefined };
            saveResult(check.id, next);
            row.render(next);
            updateSummary();
          } catch (e) {
            keep.disabled = false;
            keep.textContent = (e as Error).message;
          }
        };
        parts.push(h('div', { class: 'dk-actions' }, keep, h('span', { class: 'ck-hint' }, r.status === 'warn' ? 'Later runs are compared with it.' : 'Only if the change is meant to be.')));
      }
      if (r?.details) parts.push(detail(r.details));
      if (r?.log) {
        log.textContent = r.log;
        parts.push(h('details', { class: 'ck-output' }, h('summary', null, icon('terminal'), 'Output'), log));
      }
      body.replaceChildren(...parts);
    },
  };
  return row;
}

async function runOne(row: Row, signal: AbortSignal) {
  const { check, live } = row;
  row.running(true);
  let logText = '';
  const t0 = performance.now();
  let result: Result;
  try {
    const out = await check.run({
      signal,
      stage: live.stage,
      log(t) {
        logText += t;
        live.log.textContent = logText.length > 20_000 ? '…' + logText.slice(-20_000) : logText;
        live.log.scrollTop = live.log.scrollHeight;
        if (check.where === 'server') live.text.textContent = t.trim().split('\n').pop() ?? '';
      },
      progress(text, fraction) {
        live.text.textContent = text;
        live.bar.classList.toggle('busy', fraction === undefined);
        if (fraction !== undefined) live.bar.style.setProperty('--p', String(fraction));
      },
    });
    result = { ...out, at: Date.now(), ms: performance.now() - t0, log: logText };
  } catch (e) {
    const stopped = (e as Error).name === 'AbortError';
    result = { status: stopped ? 'warn' : 'fail', summary: stopped ? 'Stopped' : (e as Error).message, at: Date.now(), ms: performance.now() - t0, log: logText };
  }
  live.stage.replaceChildren();
  row.running(false);
  saveResult(check.id, result);
  row.render(result);
  if (result.status !== 'pass') row.open(true);
  updateSummary();
}

const runQuick = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => void runChecks(CHECKS.filter((c) => !c.slow)) }, icon('play'), 'Run quick checks');
const runAll = h('button', { class: 'btn', type: 'button', onclick: () => void runChecks(CHECKS) }, 'Run all');
const stop = h('button', { class: 'btn btn-danger', type: 'button', hidden: true, onclick: () => controller?.abort() }, icon('stop'), 'Stop');
const counts = h('div', { class: 'ck-counts', 'aria-live': 'polite' });

async function runChecks(list: Check[]) {
  if (controller) return;
  controller = new AbortController();
  const { signal } = controller;
  runQuick.disabled = runAll.disabled = true;
  stop.hidden = false;
  for (const r of rows.values()) r.el.toggleAttribute('data-queued', list.includes(r.check));
  try {
    for (const c of list) {
      if (signal.aborted) break;
      const row = rows.get(c.id)!;
      row.el.removeAttribute('data-queued');
      row.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await runOne(row, signal);
    }
  } finally {
    for (const r of rows.values()) r.el.removeAttribute('data-queued');
    controller = null;
    runQuick.disabled = runAll.disabled = false;
    stop.hidden = true;
  }
}

function updateSummary() {
  const res = loadResults();
  const n = { pass: 0, fail: 0, warn: 0, idle: 0 };
  for (const c of CHECKS) n[res[c.id]?.status ?? 'idle']++;
  counts.replaceChildren(
    ...(['fail', 'warn', 'pass', 'idle'] as const)
      .filter((k) => n[k])
      .map((k) => h('span', { class: `badge ${k}` }, `${n[k]} ${k === 'pass' ? 'passed' : k === 'fail' ? 'failed' : k === 'warn' ? 'to look at' : 'not run'}`)),
  );
}

// ---------------------------------------------------------------- page

const list = (where: Check['where']) => {
  const el = h('div', { class: 'ck-list' });
  for (const c of CHECKS.filter((c) => c.where === where)) {
    const row = makeRow(c);
    rows.set(c.id, row);
    el.append(row.el);
  }
  return el;
};

const results = loadResults();
document.body.append(
  h(
    'main',
    { class: 'dk-doc ck' },
    h(
      'header',
      { class: 'ck-header' },
      h('div', null, h('h1', null, 'Checks'), h('p', { class: 'dk-lead' }, 'Everything that proves a change is safe, in one place. Results stay in this browser between visits.')),
      h('div', { class: 'dk-actions' }, runQuick, runAll, stop),
    ),
    counts,
    h('h2', null, icon('terminal'), 'Project, run by the dev server'),
    list('server'),
    h('h2', null, icon('browser'), 'In this browser'),
    list('browser'),
    h('p', { class: 'ck-foot' }, 'Baselines and screenshots are kept in .devdata/ (not committed). "Run quick checks" leaves out the slow ones.'),
  ),
);
for (const [id, row] of rows) row.render(results[id] ?? null);
updateSummary();

const auto = query.get('run');
if (auto === 'quick' || auto === 'all') {
  query.set('run', null);
  void runChecks(auto === 'all' ? CHECKS : CHECKS.filter((c) => !c.slow));
}
