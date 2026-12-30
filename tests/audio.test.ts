// The engine that mixes it all (src/game/audio.ts), over a stand-in for Web Audio that remembers what each gain last aims at.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { COMBAT_LEVEL } from '../src/game/music';

interface Param {
  value: number;
  /** What its last event aims at. */
  aim: number;
}
interface Node {
  gain: Param;
  loopEnd?: number;
  to: Node[];
}
let nodes: Node[];

function param(): Param {
  const p = { value: 1, aim: 1 };
  const to = (v: number) => void (p.aim = v);
  return Object.assign(p, { setValueAtTime: to, linearRampToValueAtTime: to, exponentialRampToValueAtTime: to, setTargetAtTime: to, cancelScheduledValues: () => {} });
}
function node(): Node {
  const n: Record<string, unknown> = { to: [], start() {}, stop() {}, disconnect() {}, connect: (x: Node) => ((n.to as Node[]).push(x), x) };
  for (const k of ['gain', 'frequency', 'detune', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release', 'playbackRate', 'pan', 'delayTime']) n[k] = param();
  nodes.push(n as unknown as Node);
  return n as unknown as Node;
}
class FakeContext {
  currentTime = 10;
  sampleRate = 50;
  state = 'running';
  destination = node();
  resume = async () => {};
  createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
  decodeAudioData = async () => ({});
  constructor() {
    for (const k of ['Gain', 'Convolver', 'BiquadFilter', 'DynamicsCompressor', 'Oscillator', 'BufferSource', 'StereoPanner', 'WaveShaper', 'Delay']) Object.assign(this, { [`create${k}`]: node });
  }
}

beforeEach(() => {
  nodes = [];
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  const loop = (samples: number) => ({ lead: 0, samples, rate: 1 });
  vi.stubGlobal('fetch', async (url: string) => (url.endsWith('.json') ? new Response(JSON.stringify({ title: loop(60), gate: loop(70), combat: loop(33) })) : new Response(new Uint8Array(1))));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const engine = async () => (await import('../src/game/audio')).audio;
const settle = () => vi.advanceTimersByTimeAsync(50);
/** The level the war drums' loop aims at. */
const drums = () => nodes.filter((n) => n.loopEnd === 33).at(-1)!.to[0].gain.aim;

it('leaving a fight for the menus leaves its drums behind, stopped first or not', async () => {
  const audio = await engine();
  audio.unlock();
  for (const stopped of [true, false]) {
    audio.setScene('gate');
    await settle();
    audio.setIntensity(1);
    expect(drums()).toBe(COMBAT_LEVEL);
    if (stopped) audio.stopMusic();
    audio.setScene('title');
    await settle();
    expect(drums()).toBe(0);
  }
});

it('a line given up while it was decoded does not raise the background under the next one', async () => {
  const audio = await engine();
  audio.unlock();
  const read = audio.speak(new ArrayBuffer(1), () => {});
  const late = audio.speak(new ArrayBuffer(1), () => {});
  const [stop, giveUp] = [await read, await late];
  const low = () => nodes.filter((n) => n.gain.aim === 0.35).length;
  giveUp!();
  expect(low()).toBe(1);
  stop!();
  expect(low()).toBe(0);
});
