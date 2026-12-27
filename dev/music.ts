// Audition page for the generated music loops (see music/README.md); dashboard: /dev/#/music.
import './kit/page';
import { audio } from '../src/game/audio';
import { COMBAT, type LoopInfo } from '../src/game/music';
import { AMBIENCES, type Ambience } from '../src/game/ambience/presets';

/** An entry of music/loops.json: the loop the game reads, plus how it was made. */
interface Loop extends LoopInfo {
  take: string;
  seed: number;
  setting: string;
  prompt: string;
  seconds: number;
  gainDb: number;
}

const $ = (id: string) => document.getElementById(id)!;
const manifest = async (dir: string): Promise<Record<string, Loop>> => {
  const res = await fetch(`${dir}loops.json`, { cache: 'no-store' });
  return res.headers.get('content-type')?.includes('json') ? res.json() : {};
};
/** What ships, and the takes to choose from (made here by loop.py, not in git: they never ship). */
const [SHIPPED, TAKES] = ['/music/', '/music/takes/loops/'];
const [shipped, takes] = await Promise.all([manifest(SHIPPED), manifest(TAKES)]);
const loops = { ...takes, ...shipped };
const ctx = new AudioContext();
const out = ctx.createGain();
out.connect(ctx.destination);
const buffers = new Map<string, AudioBuffer>();

async function load(c: BaseAudioContext, id: string): Promise<AudioBuffer> {
  const bytes = await (await fetch(`${id in shipped ? SHIPPED : TAKES}${id}.ogg`, { cache: 'no-store' })).arrayBuffer();
  return c.decodeAudioData(bytes);
}

/** Loop start and end in seconds (decodeAudioData resamples to the context rate, seconds stay true). */
const span = (l: Loop) => [l.lead / l.rate, (l.lead + l.samples) / l.rate] as const;

let current: string | null = null;
let src: AudioBufferSourceNode | null = null;
let bed = false;
/** The game setting a loop belongs to: its id up to the first dash (gate-orchestral-101 -> gate). */
const ambienceOf = (id: string) => id.split('-')[0] as Ambience;
const vol = () => Number(($('vol') as HTMLInputElement).value);
/** The synth background, very low under the music (as planned for the game), or at full level for A/B. */
function synth(on: boolean, level = 0.3) {
  if (!on || !current) return audio.stopMusic();
  audio.unlock();
  audio.setVolumes(vol() * level, 0.8, false);
  audio.startMusic(ambienceOf(current));
}
let startedAt = 0;
let startOffset = 0;

function play(id: string, offset?: number) {
  $('synth').classList.remove('is-on');
  src?.stop();
  const buf = buffers.get(id)!;
  const [a, b] = span(loops[id]);
  src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopStart = a;
  src.loopEnd = b;
  src.connect(out);
  startOffset = offset ?? a;
  startedAt = ctx.currentTime;
  src.start(0, startOffset);
  const changed = current !== id;
  current = id;
  if (bed && (changed || !audio.running)) synth(true);
  else if (!bed) audio.stopMusic();
  const l = loops[id];
  $('nowPrompt').innerHTML = '';
  const h = document.createElement('b');
  h.textContent = `${l.setting} · take ${l.seed} (${l.seconds.toFixed(1)} s loop)`;
  const q = document.createElement('div');
  q.className = 'prompt';
  q.textContent = `Prompt: "${l.prompt}"`;
  $('nowPrompt').append(h, q);
  document.querySelectorAll<HTMLButtonElement>('#tracks button[data-id]').forEach((x) => x.classList.toggle('is-on', x.dataset.id === id));
  document.querySelectorAll<HTMLElement>('.card').forEach((c) => c.classList.toggle('is-on', c.dataset.setting === l.setting));
}

// one card per prompt, a button per take
// in the game's order: the title, the quests' settings, then the combat layer
const ORDER: string[] = [...AMBIENCES, COMBAT];
const rank = (id: string) => (ORDER.indexOf(ambienceOf(id)) + ORDER.length + 1) % (ORDER.length + 1);
const groups = new Map<string, string[]>();
for (const [id, l] of Object.entries(loops).sort(([p], [q]) => rank(p) - rank(q) || p.localeCompare(q)))
  groups.set(l.setting, [...(groups.get(l.setting) ?? []), id]);
for (const [setting, ids] of groups) {
  const card = document.createElement('section');
  card.className = 'dk-card card';
  card.dataset.setting = setting;
  const h = document.createElement('h3');
  h.textContent = setting;
  const q = document.createElement('div');
  q.className = 'prompt';
  q.textContent = `"${loops[ids[0]].prompt}"`;
  card.append(h, q);
  for (const id of ids) {
    const row = document.createElement('div');
    row.className = 'take';
    const b = document.createElement('button');
    b.className = 'btn';
    b.type = 'button';
    b.dataset.id = id;
    // a file named after its setting alone (gate.ogg) is the one the game plays
    b.textContent = `take ${loops[id].seed} · ${loops[id].seconds.toFixed(0)} s${id === ambienceOf(id) ? ' · in the game' : ''}`;
    b.onclick = async () => {
      await ctx.resume();
      if (!buffers.has(id)) buffers.set(id, await load(ctx, id));
      play(id);
    };
    const use = document.createElement('button');
    use.className = 'btn use';
    use.type = 'button';
    use.dataset.use = id;
    use.onclick = () => choose(id);
    row.append(b, use);
    card.appendChild(row);
  }
  $('tracks').appendChild(card);
}

// choosing: one take per setting, kept in this browser only (not the game's save keys)
const PICKS = 'dev-music-picks';
const picks: Record<string, number> = (() => {
  try {
    return JSON.parse(localStorage.getItem(PICKS) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
})();
// a setting already in the game starts chosen with the take it was made from
for (const [id, l] of Object.entries(loops)) if (id === ambienceOf(id) && !(id in picks)) picks[id] = l.seed;
const settings = [...new Set(Object.keys(loops).map(ambienceOf))].sort((p, q) => rank(p) - rank(q));
function choose(id: string) {
  const k = ambienceOf(id);
  const seed = loops[id].seed;
  if (picks[k] === seed) picks[k] = 0; // a second click takes the choice back
  else picks[k] = seed;
  localStorage.setItem(PICKS, JSON.stringify(picks));
  showPicks();
}
function showPicks() {
  document.querySelectorAll<HTMLButtonElement>('button.use').forEach((u) => {
    const id = u.dataset.use!;
    const on = picks[ambienceOf(id)] === loops[id].seed;
    u.classList.toggle('chosen', on);
    u.textContent = on ? '✓ Chosen' : 'Use this one';
  });
  const chosen = settings.filter((k) => picks[k]);
  const left = settings.filter((k) => !picks[k]);
  $('picksText').textContent =
    (chosen.length ? `Use in game: ${chosen.map((k) => `${k} ${picks[k]}`).join(', ')}.` : 'Nothing chosen yet.') +
    (left.length ? ` Keep the synth music for: ${left.join(', ')}.` : '');
  $('picksCount').textContent = `${chosen.length} of ${settings.length} chosen`;
}
$('copyPicks').onclick = async () => {
  const text = $('picksText').textContent ?? '';
  try {
    await navigator.clipboard.writeText(text);
    $('copyPicks').textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren($('picksText')); // no clipboard access: select it for Ctrl/Cmd+C
    $('copyPicks').textContent = 'Selected: press Ctrl/Cmd+C';
  }
  setTimeout(() => ($('copyPicks').textContent = 'Copy'), 2000);
};
showPicks();
$('seam').onclick = () => {
  if (!current) return;
  const [, b] = span(loops[current]);
  play(current, b - 5);
};
$('bed').onclick = () => {
  bed = !bed;
  $('bed').classList.toggle('is-on', bed);
  if (src) synth(bed);
};
$('synth').onclick = () => {
  if (!current) return;
  src?.stop();
  src = null;
  synth(true, 1);
  $('synth').classList.add('is-on');
};
$('stop').onclick = () => {
  src?.stop();
  src = null;
  audio.stopMusic();
  current = null;
  $('nowPrompt').textContent = '';
  document.querySelectorAll('.is-on').forEach((x) => x.classList.remove('is-on'));
  $('bed').classList.toggle('is-on', bed);
};
const setVol = () => {
  const v = vol();
  out.gain.value = v * v;
  if (audio.running) audio.setVolumes(v * ($('synth').classList.contains('is-on') ? 1 : 0.3), 0.8, false);
};
$('vol').oninput = setVol;
setVol();

// where we are in the loop, and how far from the seam
setInterval(() => {
  if (!src || !current) return void ($('pos').textContent = '');
  const [a, b] = span(loops[current]);
  const len = b - a;
  const t = startOffset + (ctx.currentTime - startedAt);
  const inLoop = (((t - a) % len) + len) % len;
  $('pos').textContent = `${current}: ${inLoop.toFixed(1)} / ${len.toFixed(1)} s · seam in ${(len - inLoop).toFixed(1)} s`;
}, 100);

// ---------------------------------------------------------------- check

export interface LoopCheck {
  id: string;
  expected: number;
  decoded: number;
  rate: number;
  seamStep: number;
  p999: number;
  ok: boolean;
}

/** Decode each loop and render 1 s either side of its seam through a looping source. */
export async function checkAll(): Promise<LoopCheck[]> {
  const res: LoopCheck[] = [];
  for (const [id, l] of Object.entries(loops)) {
    const rate = 48000;
    const c = new OfflineAudioContext(2, rate * 2, rate);
    const buf = await load(c, id);
    const [a, b] = span(l);
    const s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.loopStart = a;
    s.loopEnd = b;
    s.connect(c.destination);
    s.start(0, b - 1);
    const r = await c.startRendering();
    const x = r.getChannelData(0);
    const steps = Array.from({ length: x.length - 1 }, (_, i) => Math.abs(x[i + 1] - x[i]));
    const seamStep = Math.max(...steps.slice(rate - 32, rate + 32));
    // the 99.9th percentile of steps across the whole decoded loop
    const all = buf.getChannelData(0);
    const whole: number[] = [];
    for (let i = Math.round(a * buf.sampleRate); i < Math.round(b * buf.sampleRate) - 1; i += 3) whole.push(Math.abs(all[i + 1] - all[i]));
    whole.sort((p, q) => p - q);
    const p999 = whole[Math.floor(whole.length * 0.999)];
    const expected = l.samples + 2 * l.lead;
    const decoded = Math.round((buf.length * 48000) / buf.sampleRate);
    res.push({ id, expected, decoded, rate: buf.sampleRate, seamStep, p999, ok: Math.abs(decoded - expected) <= 2 && seamStep <= p999 });
  }
  return res;
}

$('check').onclick = async () => {
  $('out').innerHTML = '<span class="badge running">Checking…</span>';
  const rows = await checkAll();
  console.table(rows);
  $('out').innerHTML =
    '<div class="dk-scroll-x"><table class="table"><tr><th>track</th><th>samples expected</th><th>decoded (48 kHz)</th><th>decode rate</th><th>seam step</th><th>99.9% step</th><th></th></tr>' +
    rows
      .map((r) => `<tr><td>${r.id}</td><td>${r.expected}</td><td>${r.decoded}</td><td>${r.rate}</td><td>${r.seamStep.toFixed(4)}</td><td>${r.p999.toFixed(4)}</td><td><span class="badge ${r.ok ? 'pass' : 'fail'}">${r.ok ? 'ok' : 'check'}</span></td></tr>`)
      .join('') +
    '</table></div>';
};
(window as unknown as { __checkLoops: typeof checkAll }).__checkLoops = checkAll;
