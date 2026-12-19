// The checks of the dev dashboard's Checks page. Project checks are npm scripts the dev server
// runs (scripts/dev/devServer.ts); browser checks drive a tool page in a frame. A new check: add
// it to CHECKS (and, for an npm script, to SERVER_CHECKS in devServer.ts).
import { PREFIX } from '../../src/game/storage';
import { h } from './dom';
import { TOOLS } from './tools';

export type Status = 'pass' | 'fail' | 'warn';

/** What a check shows under its row; plain data, so a result can be kept between visits. */
export type Detail =
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'findings'; groups: Array<{ title: string; status: Status; items: string[] }> }
  | { kind: 'shots'; total: number; items: Array<{ name: string; px: number; max: number; missing?: 'baseline' | 'current' }> };

export interface Outcome {
  status: Status;
  summary: string;
  details?: Detail;
  /** A fingerprint check's run, ready to become its baseline. */
  candidate?: string;
}

export interface Result extends Outcome {
  at: number;
  ms: number;
  log: string;
}

export interface RunContext {
  signal: AbortSignal;
  log(text: string): void;
  progress(text: string, fraction?: number): void;
  /** Where a check shows the frame it drives. */
  stage: HTMLElement;
}

export interface Check {
  id: string;
  title: string;
  about: string;
  where: 'server' | 'browser';
  /** Left out of "Run quick checks". */
  slow?: boolean;
  run(ctx: RunContext): Promise<Outcome>;
  /** Fingerprint checks: keep a run as the baseline. */
  saveBaseline?(candidate: string): Promise<void>;
  /** Settings shown in the check's row. */
  options?(): HTMLElement;
}

// ---------------------------------------------------------------- results, kept in this browser

const RESULTS = 'ashen-dev.checks.v1';
const MAX_LOG = 60_000;

export function loadResults(): Record<string, Result> {
  try {
    return JSON.parse(localStorage.getItem(RESULTS) ?? '{}') as Record<string, Result>;
  } catch {
    return {};
  }
}

export function saveResult(id: string, r: Result) {
  const all = loadResults();
  all[id] = { ...r, log: r.log.length > MAX_LOG ? '…\n' + r.log.slice(-MAX_LOG) : r.log };
  try {
    localStorage.setItem(RESULTS, JSON.stringify(all));
  } catch {
    // storage full: keep the result without its log
    all[id].log = '';
    localStorage.setItem(RESULTS, JSON.stringify(all));
  }
}

// ---------------------------------------------------------------- helpers

const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');

function aborted(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('stopped', 'AbortError');
}

/** Run a project check on the dev server, streaming its output into the log. */
async function npmScript(id: string, ctx: RunContext): Promise<{ code: number; out: string }> {
  const res = await fetch(`/__dev/run/${id}`, { method: 'POST', signal: ctx.signal });
  if (!res.ok || !res.body) throw new Error((await res.text()) || `the dev server answered ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let out = '';
  let code = 1;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const m = JSON.parse(buf.slice(0, i)) as { out?: string; end?: number };
      buf = buf.slice(i + 1);
      if (m.out !== undefined) {
        const t = stripAnsi(m.out);
        out += t;
        ctx.log(t);
      }
      if (m.end !== undefined) code = m.end;
    }
  }
  return { code, out };
}

async function getBaseline(name: string): Promise<string | null> {
  const res = await fetch(`/__dev/baseline/${name}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`could not read the baseline: ${res.status}`);
  return res.status === 204 ? null : res.text();
}

async function putBaseline(name: string, body: string) {
  const res = await fetch(`/__dev/baseline/${name}`, { method: 'PUT', body });
  if (!res.ok) throw new Error(`could not save the baseline: ${res.status}`);
}

function until<T>(get: () => T | null | undefined | false, signal: AbortSignal, what: string, timeout = 60_000): Promise<T> {
  const t0 = performance.now();
  return new Promise((ok, fail) => {
    const tick = () => {
      if (signal.aborted) return fail(new DOMException('stopped', 'AbortError'));
      let v: T | null | undefined | false = null;
      try {
        v = get();
      } catch {
        // the frame is still loading
      }
      if (v) return ok(v);
      if (performance.now() - t0 > timeout) return fail(new Error(`timed out waiting for ${what}`));
      setTimeout(tick, 100);
    };
    tick();
  });
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok, fail) => {
    const t = setTimeout(ok, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), fail(new DOMException('stopped', 'AbortError'))), { once: true });
  });

type FrameWindow = Window & Record<string, unknown>;

/** A page in a frame of a real size (what its layout and canvas see), shown scaled down in the stage. */
function frame(ctx: RunContext, src: string, w: number, hgt: number, show = 300) {
  const scale = Math.min(1, show / w);
  const f = h('iframe', { src, width: w, height: hgt, title: src, style: `width:${w}px;height:${hgt}px;transform:scale(${scale})` });
  const box = h('div', { class: 'ck-frame', style: `width:${w * scale}px;height:${hgt * scale}px` }, f);
  ctx.stage.append(box);
  return { win: () => f.contentWindow as FrameWindow, doc: () => f.contentDocument, dispose: () => box.remove() };
}

/** A message the page in a frame posts to this one. */
function message<T>(type: string, signal: AbortSignal, timeout: number): Promise<T> {
  return new Promise((ok, fail) => {
    const done = () => {
      removeEventListener('message', on);
      clearTimeout(timer);
    };
    const on = (e: MessageEvent) => {
      const d = e.data as { source?: string; type?: string; message?: string } & Record<string, unknown>;
      if (e.origin !== location.origin || d?.source !== 'ashen-dev') return;
      if (d.type === 'error') return void (done(), fail(new Error(d.message)));
      if (d.type === type) return void (done(), ok(d as T));
    };
    const timer = setTimeout(() => (done(), fail(new Error(`timed out after ${timeout / 1000} s`))), timeout);
    signal.addEventListener('abort', () => (done(), fail(new DOMException('stopped', 'AbortError'))), { once: true });
    addEventListener('message', on);
  });
}

/** "quest  hash" lines → map. */
const hashLines = (text: string) => new Map(text.trim().split('\n').map((l) => l.trim().split(/\s+/) as [string, string]));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------- the project checks

const npm = (id: string, summarise: (out: string, code: number) => Outcome) => async (ctx: RunContext) => {
  const { code, out } = await npmScript(id, ctx);
  return summarise(out, code);
};

const SERVER: Check[] = [
  {
    id: 'test',
    title: 'Unit tests',
    about: 'npm test: the rules, content, campaign, saves, translations and every quest won by the bot (Vitest).',
    where: 'server',
    run: npm('test', (out, code) => {
      const m = out.match(/Tests\s+(.+?)\s*\(\d+\)/);
      return { status: code ? 'fail' : 'pass', summary: m ? m[1].replace(/\s*\|\s*/g, ', ') : code ? 'The tests did not run' : 'Passed' };
    }),
  },
  {
    id: 'typecheck',
    title: 'Type check',
    about: 'npm run typecheck: TypeScript over the game, the tests, the scripts and these dev pages.',
    where: 'server',
    run: npm('typecheck', (out, code) => {
      const n = (out.match(/error TS\d+/g) ?? []).length;
      return { status: code ? 'fail' : 'pass', summary: code ? plural(n, 'type error') : 'No type errors' };
    }),
  },
  {
    id: 'deadcode',
    title: 'Dead code',
    about: 'npm run deadcode: files, exports, types and dependencies nothing uses (knip).',
    where: 'server',
    run: npm('deadcode', (out, code) => {
      const kinds = [...out.matchAll(/^(Unused [^(\n]+|Unlisted [^(\n]+|Unresolved [^(\n]+|Duplicate [^(\n]+)\((\d+)\)/gm)].map((m) => `${m[1].trim().toLowerCase()} ${m[2]}`);
      return { status: code ? 'fail' : 'pass', summary: code ? (kinds.length ? kinds.join(', ').replace(/^./, (c) => c.toUpperCase()) : 'Findings: see the log') : 'Nothing unused' };
    }),
  },
  {
    id: 'cycles',
    title: 'Import cycles',
    about: 'npm run cycles: modules of src/ that import each other in a circle at run time.',
    where: 'server',
    run: npm('cycles', (out, code) => ({ status: code ? 'fail' : 'pass', summary: code ? out.trim().split('\n')[0] || 'Cycles found' : 'No import cycles' })),
  },
  {
    id: 'rules',
    title: 'Rules fingerprint',
    about: 'npm run rules:hash: the bot plays every quest over 40 seeds; the same hashes as the baseline mean the rules did not change.',
    where: 'server',
    async run(ctx) {
      const { code, out } = await npmScript('rules', ctx);
      if (code) return { status: 'fail', summary: 'The fingerprint did not run' };
      const now = hashLines(out);
      const base = await getBaseline('rules.txt');
      const candidate = out.trim();
      // the written quests' lines, and the generated floors' (delve-gen-<size>, kept out of ALL)
      const isGen = (k: string) => k.startsWith('delve-gen-');
      const quests = [...now.keys()].filter((k) => k !== 'ALL' && !isGen(k));
      const gens = [...now.keys()].filter(isGen);
      if (base === null) return { status: 'warn', summary: `No baseline yet: keep this run (${plural(quests.length, 'quest')}) as the baseline`, candidate };
      const before = hashLines(base);
      const differ = quests.filter((k) => before.get(k) !== now.get(k));
      const gone = [...before.keys()].filter((k) => k !== 'ALL' && !isGen(k) && !now.has(k));
      // a generated floor that changed is fine only with DELVE_GEN bumped (old delve saves are then dropped)
      const genNew = gens.filter((k) => !before.has(k));
      const genDiffer = gens.filter((k) => before.has(k) && before.get(k) !== now.get(k));
      if (differ.length || gone.length)
        return {
          status: 'fail',
          summary: `${differ.length + gone.length} of ${plural(quests.length, 'quest')} play differently`,
          candidate,
          details: { kind: 'table', head: ['quest', 'baseline', 'now'], rows: [...differ, ...gone].map((k) => [k, before.get(k) ?? 'none', now.get(k) ?? 'gone']) },
        };
      if (genDiffer.length)
        return {
          status: 'warn',
          summary: `${plural(quests.length, 'quest')} the same; generated floors changed (${genDiffer.join(', ')}): bump DELVE_GEN in content/delve/spec.ts if that was meant, then keep this run`,
          candidate,
          details: { kind: 'table', head: ['floors', 'baseline', 'now'], rows: genDiffer.map((k) => [k, before.get(k)!, now.get(k)!]) },
        };
      if (genNew.length) return { status: 'warn', summary: `${plural(quests.length, 'quest')} the same; no baseline for the generated floors yet: keep this run`, candidate };
      return { status: 'pass', summary: `${plural(quests.length, 'quest')} and the generated floors, the same as the baseline` };
    },
    saveBaseline: (c) => putBaseline('rules.txt', c + '\n'),
  },
  {
    id: 'delve',
    title: 'Delve bot: floors and side quests',
    about:
      'npm run delve:wins: the bot plays the three floors of a long delve over 10 seeds each; the floors it wins, and the side quests the floors offered, done and failed (scripts/dev/delveWins.ts).',
    where: 'server',
    run: npm('delve', (out, code) => {
      const all = out.match(/all floors: win (\d+%)\s+side quests offered (\d+), done (\d+) \((\S+)\), failed (\d+), open (\d+)/);
      if (code || !all) return { status: 'fail', summary: 'The bot runs did not finish' };
      const floors = [
        ...out.matchAll(/floor (\d+\/\d+): win (\d+%) \(lost (\d+), out of rounds (\d+)\)[^\n]*\n\s+side quests: offered (\d+), done (\d+) \((\S+)\), failed (\d+), open (\d+)/g),
      ];
      return {
        status: 'pass',
        summary: `Floors won ${all[1]}; side quests done ${all[3]} of ${all[2]} (${all[4]}), failed ${all[5]}`,
        details: {
          kind: 'table',
          head: ['floor', 'won', 'lost', 'out of rounds', 'side quests', 'done', 'failed', 'open'],
          rows: floors.map((m) => [m[1], m[2], m[3], m[4], m[5], `${m[6]} (${m[7]})`, m[8], m[9]]),
        },
      };
    }),
  },
  {
    id: 'build',
    title: 'Production build',
    about: 'npm run build: the type check, then the Vite build into dist/, as CI does before publishing.',
    where: 'server',
    slow: true,
    run: npm('build', (out, code) => {
      const js = out.match(/index-[\w-]+\.js\s+([\d,.]+ kB)\s*│\s*gzip:\s*([\d,.]+ kB)/);
      const t = out.match(/built in ([\d.]+\s*m?s)/);
      if (code) return { status: 'fail', summary: 'The build failed' };
      return { status: 'pass', summary: js ? `Game script ${js[1]} (${js[2]} compressed)${t ? `, built in ${t[1]}` : ''}` : 'Built' };
    }),
  },
];

// ---------------------------------------------------------------- the browser checks

type Hash = { all: string; count: number; geo: string; mat: string; xf: string };

const scene: Check = {
  id: 'scene',
  title: 'Scene fingerprint',
  about: "Builds every quest's 3D world and the title scene at high and low quality, and hashes geometry, materials, textures, lights and placement. The same hashes as the baseline mean the 3D world did not change.",
  where: 'browser',
  async run(ctx) {
    const build = async (what: string) => {
      ctx.progress(what);
      const f = frame(ctx, '/dev/sceneHash.html', 800, 500, 240);
      try {
        return (await message<{ hashes: Record<string, Hash> }>('scene-hashes', ctx.signal, 180_000)).hashes;
      } finally {
        f.dispose();
      }
    };
    const hashes = await build('Building every scene…');
    const candidate = JSON.stringify(hashes, null, 1);
    const n = Object.keys(hashes).length;
    const base = await getBaseline('scene.json');
    if (base === null) return { status: 'warn', summary: `No baseline yet: keep this run (${plural(n, 'scene')}) as the baseline`, candidate };
    const before = JSON.parse(base) as Record<string, Hash>;
    const differ = (now: Record<string, Hash>) => [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(now[k]));
    const first = differ(hashes);
    if (!first.length) return { status: 'pass', summary: `${plural(n, 'scene')}, the same as the baseline` };
    // a change must show up twice: a second build tells a real change from a scene that is not built the same way each time
    const again = await build(`${plural(first.length, 'scene')} changed: building them again to confirm…`);
    const unstable = [...new Set([...Object.keys(hashes), ...Object.keys(again)])].filter((k) => JSON.stringify(hashes[k]) !== JSON.stringify(again[k]));
    const what = (a?: Hash, b?: Hash) =>
      !a ? 'new scene' : !b ? 'scene gone' : [a.geo !== b.geo && 'geometry', a.mat !== b.mat && 'materials', a.xf !== b.xf && 'placement', a.count !== b.count && `objects ${a.count} → ${b.count}`].filter(Boolean).join(', ') || 'lights, fog or background';
    if (unstable.length)
      return {
        status: 'warn',
        summary: `Unstable: ${plural(unstable.length, 'scene')} came out differently in two builds of the same code`,
        details: { kind: 'table', head: ['scene', 'what differed between the builds'], rows: unstable.map((k) => [k, `${what(hashes[k], again[k])} (see /dev/sceneHash.html?detail=${k})`]) },
      };
    return {
      status: 'fail',
      summary: `${first.length} of ${plural(n, 'scene')} changed`,
      candidate,
      details: { kind: 'table', head: ['scene', 'what changed'], rows: first.map((k) => [k, what(before[k], hashes[k])]) },
    };
  },
  saveBaseline: (c) => putBaseline('scene.json', c),
};

interface LoopCheck {
  id: string;
  expected: number;
  decoded: number;
  rate: number;
  seamStep: number;
  p999: number;
  ok: boolean;
}

const music: Check = {
  id: 'music',
  title: 'Music loop points',
  about: 'Decodes every music loop and renders the moment it wraps around: the length must match and the wrap must not click.',
  where: 'browser',
  async run(ctx) {
    ctx.progress('Decoding the loops…');
    const f = frame(ctx, '/dev/music.html', 800, 600, 0);
    try {
      const checkLoops = await until(() => f.win().__checkLoops as (() => Promise<LoopCheck[]>) | undefined, ctx.signal, 'the music page');
      const rows = await checkLoops();
      const bad = rows.filter((r) => !r.ok);
      return {
        status: bad.length ? 'fail' : 'pass',
        summary: bad.length ? `${bad.length} of ${plural(rows.length, 'loop')} to listen to again` : `${plural(rows.length, 'loop')}, no click at the loop point`,
        details: {
          kind: 'table',
          head: ['loop', 'samples expected', 'decoded', 'step at loop point', '99.9 % step', ''],
          rows: rows.map((r) => [r.id, String(r.expected), String(r.decoded), r.seamStep.toFixed(4), r.p999.toFixed(4), r.ok ? 'ok' : 'check']),
        },
      };
    } finally {
      f.dispose();
    }
  },
};

/** Share of a canvas's pixels that show something (not black, not see-through), read right after the page draws. */
function litShare(win: Window, canvas: HTMLCanvasElement): Promise<number> {
  return new Promise((ok) =>
    win.requestAnimationFrame(() => {
      const c = new OffscreenCanvas(80, 50);
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(canvas, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] + d[i + 1] + d[i + 2] > 36) lit++;
      ok(lit / (c.width * c.height));
    }),
  );
}

const previews: Check = {
  id: 'previews',
  title: '3D previews draw',
  about:
    'Opens each 3D preview of the dashboard in a frame and checks that its picture fills the frame and shows something, with no error on the way: a page that loads but draws nothing (a canvas sized to zero, a black screen) fails here.',
  where: 'browser',
  async run(ctx) {
    const list = TOOLS.filter((t) => t.group === '3D previews');
    const rows: string[][] = [];
    let bad = 0;
    for (const [i, tool] of list.entries()) {
      ctx.progress(`${tool.title}…`, i / list.length);
      const f = frame(ctx, tool.path, 800, 500);
      const errors: string[] = [];
      const onMsg = (e: MessageEvent) => {
        const d = e.data as { source?: string; type?: string; message?: string };
        if (e.source === f.win() && d?.source === 'ashen-dev' && d.type === 'error') errors.push(d.message ?? '');
      };
      addEventListener('message', onMsg);
      try {
        const biggest = () => {
          const cs = [...(f.doc()?.querySelectorAll('canvas') ?? [])];
          return cs.sort((a, b) => b.width * b.height - a.width * a.height)[0];
        };
        let size = '';
        let share = 0;
        const t0 = performance.now();
        // the scene may still be loading: look again until it shows, for up to 20 s
        while (performance.now() - t0 < 20_000) {
          await wait(800, ctx.signal);
          const c = biggest();
          if (!c) continue;
          size = `${c.width}×${c.height}`;
          share = await litShare(f.win(), c);
          if (share > 0.05 && c.height > 1) break;
        }
        const c = biggest();
        const small = !c || c.width < 100 || c.height < 100;
        const ok = !small && share > 0.05 && !errors.length;
        if (!ok) bad++;
        rows.push([tool.title, size || 'no canvas', `${Math.round(share * 100)} %`, errors[0] ?? '', ok ? 'ok' : 'check']);
        ctx.log(`${tool.title}: ${size || 'no canvas'}, ${Math.round(share * 100)} % lit${errors.length ? `, ${errors.length} error(s)` : ''}`);
      } finally {
        removeEventListener('message', onMsg);
        f.dispose();
      }
    }
    return {
      status: bad ? 'fail' : 'pass',
      summary: bad ? `${bad} of ${plural(list.length, 'preview')} draw nothing or report an error` : `${plural(list.length, 'preview')}, each draws`,
      details: { kind: 'table', head: ['preview', 'picture', 'lit', 'error', ''], rows },
    };
  },
};

/** Pixels of a PNG (the browser decodes both sides the same way). */
async function pixels(png: Blob): Promise<ImageData> {
  const bmp = await createImageBitmap(png, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  return g.getImageData(0, 0, c.width, c.height);
}

/** Pixels that differ by more than 2 in a channel, and the biggest difference. */
function compare(a: ImageData, b: ImageData): { px: number; max: number } {
  if (a.width !== b.width || a.height !== b.height) return { px: a.width * a.height, max: 255 };
  let px = 0;
  let max = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (d > 2) px++;
    if (d > max) max = d;
  }
  return { px, max };
}

const fxShots: Check = {
  id: 'fx',
  title: 'Effects screenshots',
  about: 'Every effect at 0.2, 0.6 and 1 s, at high and low quality, shot with the same random numbers each time and compared pixel by pixel with the baseline shots.',
  where: 'browser',
  slow: true,
  async run(ctx) {
    const base = new Set((await (await fetch('/__dev/fx/baseline', { cache: 'no-store' })).json()) as string[]);
    await fetch('/__dev/fx/clear', { method: 'POST' });
    const f = frame(ctx, '/dev/fx.html', 800, 500, 320);
    try {
      type Capture = (onShot: (name: string, png: Blob, i: number, total: number) => Promise<void>) => Promise<number>;
      const fx = await until(() => f.win().fxDebug as { captureAll: Capture } | undefined, ctx.signal, 'the effects page');
      const items: Extract<Detail, { kind: 'shots' }>['items'] = [];
      const taken = new Set<string>();
      const upload = async (name: string, png: Blob) => {
        const res = await fetch(`/__dev/fx/current/${name}`, { method: 'PUT', body: png });
        if (!res.ok) throw new Error(`could not keep ${name}: ${res.status}`);
      };
      const total = await fx.captureAll(async (name, png, i, n) => {
        aborted(ctx.signal);
        ctx.progress(`Shot ${i + 1} of ${n}: ${name.replace('.png', '')}`, (i + 1) / n);
        taken.add(name);
        if (!base.has(name)) {
          await upload(name, png);
          if (base.size) items.push({ name, px: 0, max: 0, missing: 'baseline' });
          return;
        }
        const before = await fetch(`/__dev/fx/baseline/${name}`, { cache: 'no-store' }).then((r) => r.blob());
        const d = compare(await pixels(before), await pixels(png));
        if (d.px) {
          items.push({ name, ...d });
          await upload(name, png);
        }
      });
      if (!base.size) return { status: 'warn', summary: `No baseline yet: keep these ${total} shots as the baseline`, candidate: 'fx' };
      for (const name of base) if (!taken.has(name)) items.push({ name, px: 0, max: 0, missing: 'current' });
      if (!items.length) return { status: 'pass', summary: `${total} shots, the same as the baseline` };
      return { status: 'fail', summary: `${items.length} of ${total} shots differ`, candidate: 'fx', details: { kind: 'shots', total, items } };
    } finally {
      f.dispose();
    }
  },
  async saveBaseline() {
    const res = await fetch('/__dev/fx/promote', { method: 'POST' });
    if (!res.ok) throw new Error(`could not save the baseline: ${res.status}`);
  },
};

// the UI sweep: screen sizes and languages to run it at, kept in this browser
const SIZES = { '1280×800': [1280, 800], '412×915': [412, 915], '915×412': [915, 412] } as const;
const LANGS = ['en', 'fr'] as const;
type SweepRun = { size: keyof typeof SIZES; lang: (typeof LANGS)[number] };
const SWEEP = 'ashen-dev.uisweep';
const DEFAULT_SWEEP: SweepRun[] = [
  { size: '1280×800', lang: 'en' },
  { size: '412×915', lang: 'fr' },
];
function sweepRuns(): SweepRun[] {
  try {
    const v = JSON.parse(localStorage.getItem(SWEEP) ?? 'null') as SweepRun[] | null;
    return v?.length ? v : DEFAULT_SWEEP;
  } catch {
    return DEFAULT_SWEEP;
  }
}

type Finding = { kind: string; text: string; where: string };

const uiSweep: Check = {
  id: 'uisweep',
  title: 'UI layout sweep',
  about: "Plays through every screen, dialog and HUD state in the game and looks for cut-off text, text off the screen and text outside its frame. It plays the campaign forward, so the game's save is copied first and put back afterwards.",
  where: 'browser',
  slow: true,
  options() {
    const box = h('div', { class: 'ck-chips', role: 'group', 'aria-label': 'Sizes and languages to sweep' });
    const chosen = sweepRuns();
    for (const size of Object.keys(SIZES) as Array<keyof typeof SIZES>)
      for (const lang of LANGS) {
        const on = chosen.some((r) => r.size === size && r.lang === lang);
        const b = h('button', { class: `btn btn-sm${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on) }, `${size} · ${lang.toUpperCase()}`);
        b.onclick = () => {
          b.classList.toggle('is-on');
          b.setAttribute('aria-pressed', String(b.classList.contains('is-on')));
          const runs = [...box.querySelectorAll<HTMLElement>('.is-on')].map((x) => {
            const [s, l] = x.textContent!.split(' · ');
            return { size: s, lang: l.toLowerCase() } as SweepRun;
          });
          localStorage.setItem(SWEEP, JSON.stringify(runs));
        };
        box.append(b);
      }
    return box;
  },
  async run(ctx) {
    const runs = sweepRuns();
    // the game's save, put back exactly as it was whatever happens
    const saved = Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .map((k) => [k, localStorage.getItem(k)!] as const);
    const restore = () => {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
      for (const [k, v] of saved) localStorage.setItem(k, v);
    };
    const groups: Extract<Detail, { kind: 'findings' }>['groups'] = [];
    try {
      for (const [i, r] of runs.entries()) {
        aborted(ctx.signal);
        restore();
        const settings = JSON.parse(localStorage.getItem(`${PREFIX}settings`) ?? '{}') as Record<string, unknown>;
        localStorage.setItem(`${PREFIX}settings`, JSON.stringify({ ...settings, lang: r.lang }));
        ctx.progress(`${r.size} · ${r.lang.toUpperCase()}: starting the game (${i + 1} of ${runs.length})`, i / runs.length);
        const [w, hgt] = SIZES[r.size];
        const f = frame(ctx, '/', w, hgt, 220);
        try {
          await until(() => (f.doc()?.querySelectorAll('button').length ?? 0) > 2, ctx.signal, 'the title screen');
          await wait(1500, ctx.signal);
          // load the sweep inside the game's page, so it shares the game's modules
          const s = f.doc()!.createElement('script');
          s.type = 'module';
          s.textContent = "await import('/dev/uiSweep.ts');";
          f.doc()!.head.append(s);
          const sweep = await until(() => f.win().__uiSweep as (() => Promise<Record<string, Finding[] | string>>) | undefined, ctx.signal, 'the sweep');
          ctx.progress(`${r.size} · ${r.lang.toUpperCase()}: going through every screen (${i + 1} of ${runs.length})`, (i + 0.5) / runs.length);
          const out = await sweep();
          for (const [screen, v] of Object.entries(out)) {
            const items = typeof v === 'string' ? [v] : v.map((x) => `${x.kind}: "${x.text}" (${x.where})`);
            const status: Status = typeof v === 'string' || v.some((x) => x.kind !== 'ellipsis') ? 'fail' : 'warn';
            groups.push({ title: `${r.size} · ${r.lang.toUpperCase()} › ${screen}`, status, items });
            ctx.log(`${r.size} ${r.lang} ${screen}:\n  ${items.join('\n  ')}\n`);
          }
        } finally {
          f.dispose();
        }
      }
    } finally {
      restore();
    }
    const fails = groups.filter((g) => g.status === 'fail');
    const n = groups.reduce((a, g) => a + g.items.length, 0);
    const where = plural(runs.length, 'size and language', 'sizes and languages');
    if (!groups.length) return { status: 'pass', summary: `No layout faults at ${where}` };
    return {
      status: fails.length ? 'fail' : 'warn',
      summary: fails.length ? `${plural(n, 'fault')} on ${plural(groups.length, 'screen')}` : `Only text cut with an ellipsis (${n}): read them`,
      details: { kind: 'findings', groups },
    };
  },
};

export const CHECKS: Check[] = [...SERVER, previews, scene, music, fxShots, uiSweep];
