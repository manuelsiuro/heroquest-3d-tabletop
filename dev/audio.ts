// Audition and measurement page for the background (see src/game/soundscape.ts).
import { audio } from '../src/game/audio';
import { AMBIENCES, Ambience, darkReverb, Soundscape } from '../src/game/soundscape';

const SR = 44100;
const $ = (id: string) => document.getElementById(id)!;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- audition

let current: Ambience | null = null;
let combat = false;
for (const a of AMBIENCES) {
  const b = document.createElement('button');
  b.textContent = a;
  b.onclick = () => {
    audio.unlock();
    audio.setVolumes(Number(($('vol') as HTMLInputElement).value), 0.8, false);
    audio.startMusic(a);
    current = a;
    document.querySelectorAll('#amb button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('amb').appendChild(b);
}
$('combat').onclick = () => {
  combat = !combat;
  audio.setIntensity(combat ? 1 : 0);
  $('combat').classList.toggle('on', combat);
};
$('stop').onclick = () => {
  audio.stopMusic();
  current = null;
  document.querySelectorAll('#amb button').forEach((x) => x.classList.remove('on'));
};
$('vol').oninput = () => audio.setVolumes(Number(($('vol') as HTMLInputElement).value), 0.8, false);
void current;

// ---------------------------------------------------------------- offline renders

/** The new background, wired as in the game at full music volume. */
export async function renderNew(amb: Ambience, intensity: number, seconds = 24, seed = 7): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, SR * seconds, SR);
  const rand = seeded(seed);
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

/** The 0.1 background, rebuilt here with absolute times so it can be rendered and compared. */
export async function renderOld(theme: number, intensity: number, seconds = 24, seed = 7): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, SR * seconds, SR);
  const rand = seeded(seed);
  const music = c.createGain();
  music.gain.value = 0.55;
  music.connect(c.destination);
  const explore = c.createGain();
  const fight = c.createGain();
  explore.gain.value = 1 - intensity * 0.45;
  fight.gain.value = intensity * 0.9;
  explore.connect(music);
  fight.connect(music);
  const noise = c.createBuffer(1, SR * 2, SR);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1;
  const reverb = c.createConvolver();
  const len = Math.floor(SR * 2.6);
  const ir = c.createBuffer(2, len, SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  reverb.buffer = ir;
  const wet = c.createGain();
  wet.gain.value = 0.28;
  reverb.connect(wet).connect(c.destination);

  const tone = (t: number, freq: number, dur: number, o: { type?: OscillatorType; vol?: number; attack?: number; slide?: number; rev?: number; dest?: AudioNode; filter?: number }) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * o.slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(o.dest ?? music);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(reverb);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  };
  const hiss = (t: number, dur: number, o: { vol: number; freq: number; q?: number; type?: BiquadFilterType; dest: AudioNode }) => {
    const src = c.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.value = o.freq;
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(o.dest);
    src.start(t, rand() * 1.5);
    src.stop(t + dur + 0.05);
  };
  const pad = (t: number, freq: number, dur: number) => {
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.05);
    for (const det of [-7, 7]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + dur * 1.1);
    }
    f.connect(g).connect(explore);
    const s = c.createGain();
    s.gain.value = 0.5;
    g.connect(s).connect(reverb);
  };
  // ambience
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 220;
  const lfo = c.createOscillator();
  const lfoG = c.createGain();
  lfo.frequency.value = 0.07;
  lfoG.gain.value = 90;
  lfo.connect(lfoG).connect(lp.frequency);
  const ag = c.createGain();
  ag.gain.value = 0.12;
  src.connect(lp).connect(ag).connect(music);
  src.start();
  lfo.start();
  for (let t = 1.7; t < seconds; t += 1.7) if (rand() < 0.35) tone(t, 1400 + rand() * 900, 0.12, { vol: 0.03, slide: 0.6, rev: 0.9 });
  // score
  const m = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
  const roots = [62, 58, 60, 57];
  const shift = [0, 0, -2, 1, -1, 2, -3][theme % 7];
  const beatLen = 60 / (intensity > 0.5 ? 84 : 66) / 2;
  const arp = [0, 7, 12, 15, 12, 7, 3, 7];
  for (let beat = 0, t = 0.1; t < seconds; beat++, t += beatLen) {
    const bar = Math.floor(beat / 16) % roots.length;
    const step = beat % 16;
    const root = roots[bar] + shift;
    if (step === 0) {
      for (const iv of bar === 3 ? [0, 4, 7] : [0, 3, 7]) pad(t, m(root - 12 + iv), beatLen * 16);
      tone(t, m(root - 24), beatLen * 16, { vol: 0.16, attack: 1, dest: explore });
    }
    if (step % 2 === 0 && rand() < 0.55) tone(t, m(root + arp[(step / 2) % arp.length]), 0.9, { type: 'triangle', vol: 0.045, attack: 0.02, dest: explore, rev: 0.6 });
    if (step % 2 === 0) tone(t, m(root - 24), 0.22, { type: 'sawtooth', vol: 0.12, filter: 260, dest: fight });
    if (step % 8 === 0 || step === 11) {
      tone(t, 58, 0.35, { vol: 0.5, slide: 0.5, dest: fight });
      hiss(t, 0.1, { freq: 160, type: 'lowpass', vol: 0.25, dest: fight });
    }
    if (step % 4 === 2) hiss(t, 0.05, { freq: 7000, q: 1, vol: 0.05, dest: fight });
  }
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
    rows.push({ name: `old ${i ? 'combat' : 'explore'}`, ...analyse(await renderOld(1, i, seconds)) });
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
    '<table><tr><th>background</th><th>peak</th><th>level dB</th><th>heard dB(A)</th><th>centre Hz</th><th>heard centre Hz</th><th>&lt; 80 Hz</th><th>80–250</th><th>250–1k</th><th>&gt; 1 kHz</th></tr>' +
    rows
      .map(
        (r) =>
          `<tr><td>${r.name}</td><td>${r.peak.toFixed(3)}</td><td>${r.rmsDb.toFixed(1)}</td><td>${r.loudDb.toFixed(1)}</td><td>${r.centroidHz.toFixed(0)}</td><td>${r.heardHz.toFixed(0)}</td><td>${pct(r.sub)}</td><td>${pct(r.low)}</td><td>${pct(r.mid)}</td><td>${pct(r.high)}</td></tr>`
      )
      .join('') +
    '</table>';
}

$('measure').onclick = async () => {
  $('out').textContent = 'Rendering…';
  table(await measureAll());
};

let live: AudioBufferSourceNode | null = null;
let liveCtx: AudioContext | null = null;
async function playOld(intensity: number) {
  audio.stopMusic();
  live?.stop();
  liveCtx ??= new AudioContext();
  const buf = await renderOld(1, intensity);
  live = liveCtx.createBufferSource();
  live.buffer = buf;
  const g = liveCtx.createGain();
  g.gain.value = Number(($('vol') as HTMLInputElement).value);
  live.connect(g).connect(liveCtx.destination);
  live.start();
}
$('old').onclick = () => void playOld(0);
$('oldc').onclick = () => void playOld(1);

Object.assign(window, { __measure: measureAll, __renderNew: renderNew, __analyse: analyse });
