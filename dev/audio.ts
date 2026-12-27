// Audition and measurement page for the background (see src/game/soundscape.ts); dashboard: /dev/#/audio.
import './kit/page';
import { audio } from '../src/game/audio';
import { AMBIENCES, type Ambience } from '../src/game/ambience/presets';
import { darkReverb, Soundscape } from '../src/game/soundscape';
import { rng } from '../src/lib/math';

const SR = 44100;
const $ = (id: string) => document.getElementById(id)!;

// ---------------------------------------------------------------- audition

let combat = false;
let bossLevel: 0 | 1 | 2 = 0;
const BOSS_LABELS = ['Boss: Off', 'Boss: Engaged', 'Boss: Phase 2'] as const;
const currentVol = () => Number(($('vol') as HTMLInputElement).value);
for (const a of AMBIENCES) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.type = 'button';
  b.textContent = a;
  b.onclick = () => {
    audio.unlock();
    audio.setVolumes(currentVol(), 0.8, false);
    audio.startMusic(a);
    document.querySelectorAll('#amb button').forEach((x) => x.classList.toggle('is-on', x === b));
  };
  $('amb').appendChild(b);
}
$('combat').onclick = () => {
  combat = !combat;
  audio.setIntensity(combat ? 1 : 0);
  $('combat').classList.toggle('is-on', combat);
};
$('boss').onclick = () => {
  audio.unlock();
  audio.setVolumes(currentVol(), 0.8, false);
  bossLevel = ((bossLevel + 1) % 3) as 0 | 1 | 2;
  audio.setBoss(bossLevel);
  $('boss').textContent = BOSS_LABELS[bossLevel];
  $('boss').classList.toggle('is-on', bossLevel > 0);
};
$('stop').onclick = () => {
  audio.stopMusic();
  bossLevel = 0;
  audio.setBoss(0);
  $('boss').textContent = BOSS_LABELS[0];
  $('boss').classList.remove('is-on');
  document.querySelectorAll('#amb button').forEach((x) => x.classList.remove('is-on'));
};
$('vol').oninput = () => audio.setVolumes(currentVol(), 0.8, false);

const SFX_BUTTONS: Array<{ label: string; play(): void }> = [
  ...(['step', 'step_water', 'step_rubble', 'step_gravel', 'step_wood', 'stepMonster', 'stepMonster_water', 'stepMonster_rubble'] as const).map((key) => ({
    label: key === 'step' ? 'step (stone)' : key,
    play: () => audio.play(key),
  })),
  ...(['swing_blade', 'hit_blade', 'swing_heavy', 'hit_heavy', 'swing_blunt', 'hit_blunt', 'hit_pierce'] as const).map((key) => ({
    label: key,
    play: () => audio.play(key),
  })),
  { label: 'dice (hero)', play: () => audio.playDiceClack(1, 0, 'hero') },
  { label: 'dice (foe)', play: () => audio.playDiceClack(1, 0, 'foe') },
  { label: 'dice (d6)', play: () => audio.playDiceClack(1, 0, 'd6') },
];
for (const item of SFX_BUTTONS) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.type = 'button';
  b.textContent = item.label;
  b.onclick = () => {
    audio.unlock();
    audio.setVolumes(currentVol(), 0.8, false);
    item.play();
  };
  $('sfx').appendChild(b);
}

// ---------------------------------------------------------------- offline renders

/** The new background, wired as in the game at full music volume. */
export async function renderNew(amb: Ambience, intensity: number, seconds = 24, seed = 7): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, SR * seconds, SR);
  const rand = rng(seed);
  const music = c.createGain();
  music.gain.value = 0.9;
  music.connect(c.destination);
  const reverb = c.createConvolver();
  reverb.buffer = darkReverb(c, rand);
  const wet = c.createGain();
  wet.gain.value = 0.3;
  reverb.connect(wet).connect(c.destination);
  const send = c.createGain();
  send.gain.value = 0.9;
  send.connect(reverb);
  const scape = new Soundscape(c, music, send, rand);
  scape.start(amb);
  if (intensity) scape.setIntensity(intensity);
  scape.schedule(seconds);
  return c.startRendering();
}

// ---------------------------------------------------------------- analysis

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export interface Stats {
  peak: number;
  rmsDb: number;
  /** A-weighted level: roughly how loud it sounds. */
  loudDb: number;
  /** Centre of the spectrum as measured, and as heard (A-weighted). */
  centroidHz: number;
  heardHz: number;
  /** Shares of the energy: under 80 Hz (lost on a phone), 80–250 Hz, 250 Hz–1 kHz, above 1 kHz. */
  sub: number;
  low: number;
  mid: number;
  high: number;
}

const aWeight = (f: number) => {
  const f2 = f * f;
  const a = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return a * a * 1.585; // power gain, +2 dB so 1 kHz = 0 dB
};

export function analyse(buf: AudioBuffer, skip = 5): Stats {
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < l.length; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  const N = 8192;
  const power = new Float64Array(N / 2);
  let frames = 0;
  let sq = 0;
  let count = 0;
  let win = 0;
  for (let i = 0; i < N; i++) win += (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))) ** 2;
  for (let s = Math.floor(skip * buf.sampleRate); s + N <= l.length; s += N / 2) {
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const v = (l[s + i] + r[s + i]) / 2;
      sq += v * v;
      count++;
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
    }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  let total = 0;
  let weighted = 0;
  let heard = 0;
  let heardW = 0;
  const band = [0, 0, 0, 0];
  for (let k = 1; k < N / 2; k++) {
    const f = (k * buf.sampleRate) / N;
    const p = power[k] / Math.max(1, frames);
    total += p;
    weighted += p * f;
    const pa = p * aWeight(f);
    heard += pa;
    heardW += pa * f;
    band[f < 80 ? 0 : f < 250 ? 1 : f < 1000 ? 2 : 3] += p;
  }
  return {
    peak,
    rmsDb: 10 * Math.log10(sq / Math.max(1, count) + 1e-12),
    // Parseval: mean square = 2 · Σ|X|² / (N · Σw²)
    loudDb: 10 * Math.log10((2 * heard) / (N * win) + 1e-12),
    centroidHz: weighted / total,
    heardHz: heardW / heard,
    sub: band[0] / total,
    low: band[1] / total,
    mid: band[2] / total,
    high: band[3] / total,
  };
}

export async function measureAll(seconds = 24) {
  const rows: Array<{ name: string } & Stats> = [];
  for (const i of [0, 1]) {
    for (const a of AMBIENCES) {
      if (a === 'title' && i) continue;
      rows.push({ name: `${a} ${i ? 'combat' : 'explore'}`, ...analyse(await renderNew(a, i, seconds)) });
    }
  }
  return rows;
}

function table(rows: Awaited<ReturnType<typeof measureAll>>) {
  const pct = (v: number) => (v * 100).toFixed(1) + ' %';
  $('out').innerHTML =
    '<div class="dk-scroll-x"><table class="table"><tr><th>background</th><th>peak</th><th>level dB</th><th>heard dB(A)</th><th>centre Hz</th><th>heard centre Hz</th><th>&lt; 80 Hz</th><th>80–250</th><th>250–1k</th><th>&gt; 1 kHz</th></tr>' +
    rows
      .map(
        (r) =>
          `<tr><td>${r.name}</td><td>${r.peak.toFixed(3)}</td><td>${r.rmsDb.toFixed(1)}</td><td>${r.loudDb.toFixed(1)}</td><td>${r.centroidHz.toFixed(0)}</td><td>${r.heardHz.toFixed(0)}</td><td>${pct(r.sub)}</td><td>${pct(r.low)}</td><td>${pct(r.mid)}</td><td>${pct(r.high)}</td></tr>`
      )
      .join('') +
    '</table></div>';
}

$('measure').onclick = async () => {
  $('out').innerHTML = '<span class="badge running">Rendering…</span>';
  table(await measureAll());
};

Object.assign(window, { __measure: measureAll, __renderNew: renderNew, __analyse: analyse });
