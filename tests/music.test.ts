import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMBAT_LEVEL, MusicTracks, TRACK_LEVEL } from '../src/game/music';
import { AMBIENCES } from '../src/game/ambience/presets';


// A stand-in for the bits of Web Audio MusicTracks uses: it records what was asked of it.
function fakeContext() {
  const sources: { buffer: unknown; loop: boolean; loopStart: number; loopEnd: number; started?: [number, number]; stopped?: number }[] = [];
  // each gain records the value its last event aims at (`target`) and the value it starts from
  // (`from`): the event before it, or the param's own value when cancelling left none
  const gains: { target: number; from: number }[] = [];
  const ctx = {
    currentTime: 10,
    createBufferSource() {
      const s = {
        buffer: null as unknown,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        started: undefined as [number, number] | undefined,
        stopped: undefined as number | undefined,
        connect: (n: unknown) => n,
        start(t: number, off: number) {
          s.started = [t, off];
        },
        stop(t: number) {
          s.stopped = t;
        },
      };
      sources.push(s);
      return s;
    },
    createGain() {
      const rec = { target: 1, from: 1 };
      gains.push(rec);
      const events: { v: number; t: number }[] = [];
      const add = (v: number, t: number) => {
        rec.from = events.length ? events[events.length - 1].v : param.value;
        events.push({ v, t });
        rec.target = v;
      };
      const param = {
        value: 1, // Web Audio's default gain
        setValueAtTime: add,
        linearRampToValueAtTime: add,
        setTargetAtTime: add,
        cancelScheduledValues: (t: number) => {
          while (events.length && events[events.length - 1].t >= t) events.pop();
        },
      };
      return { gain: param, connect: (n: unknown) => n };
    },
    decodeAudioData: async (bytes: ArrayBuffer) => {
      if (new Uint8Array(bytes)[0] === 0) throw new Error('cannot decode');
      return { length: 1 } as unknown as AudioBuffer;
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, sources, gains };
}

const LOOPS = {
  gate: { lead: 12000, samples: 480000, rate: 48000 },
  forge: { lead: 12000, samples: 960000, rate: 48000 },
  broken: { lead: 12000, samples: 48000, rate: 48000 },
  combat: { lead: 12000, samples: 240000, rate: 48000 },
};

function fakeFetch(files: Record<string, unknown> = LOOPS) {
  const asked: string[] = [];
  const fetcher = (async (url: string) => {
    asked.push(url);
    if (url.endsWith('loops.json')) return new Response(JSON.stringify(files));
    const id = url.split('/').pop()!.replace('.ogg', '');
    if (!(id in files)) return new Response('', { status: 404 });
    return new Response(new Uint8Array([id === 'broken' ? 0 : 1]));
  }) as unknown as typeof fetch;
  return { fetcher, asked };
}

describe('generated music tracks', () => {
  it('loops only the inner part of the file and lines up the combat layer silent', async () => {
    const { ctx, sources, gains } = fakeContext();
    const { fetcher } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    expect(await m.play('gate')).toBe(true);
    expect(m.playing).toBe('gate');
    const [track, combat] = sources;
    expect(track.loop).toBe(true);
    expect(track.loopStart).toBeCloseTo(0.25);
    expect(track.loopEnd).toBeCloseTo(10.25);
    expect(track.started).toEqual([10, track.loopStart]);
    expect(gains[0].target).toBe(TRACK_LEVEL);
    expect(combat.loopEnd).toBeCloseTo(5.25);
    expect(m.hasCombat).toBe(true);
    expect(gains[1].target).toBe(0);
    expect(gains[1].from).toBe(0); // silent from the first sample, not fading down from full
    m.setIntensity(1);
    expect(gains[1].target).toBe(COMBAT_LEVEL);
    m.setIntensity(0);
    expect(gains[1].target).toBe(0);
  });

  it('says no for a setting without a track or a file it cannot decode', async () => {
    const { ctx } = fakeContext();
    const { fetcher } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    expect(await m.play('cavern')).toBe(false);
    expect(await m.play('broken')).toBe(false);
    expect(m.playing).toBe(null);
  });

  it('plays nothing and fails quietly when there is no manifest', async () => {
    const { ctx, sources } = fakeContext();
    const fetcher = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    expect(await m.play('gate')).toBe(false);
    expect(sources).toHaveLength(0);
  });

  it('starts only the last setting asked for when calls overlap, and fades the old one out', async () => {
    const { ctx, sources } = fakeContext();
    const { fetcher } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    const [a, b] = await Promise.all([m.play('gate'), m.play('forge')]);
    expect([a, b]).toEqual([false, true]);
    expect(m.playing).toBe('forge');
    expect(sources.filter((s) => s.loopEnd > 20)).toHaveLength(1); // forge, 20 s
    expect(sources.filter((s) => Math.abs(s.loopEnd - 10.25) < 1e-6)).toHaveLength(0); // gate never started
    expect(await m.play('gate')).toBe(true);
    expect(sources.find((s) => s.loopEnd > 20)!.stopped).toBeGreaterThan(10);
  });

  it('going back to the playing setting cancels a switch still loading', async () => {
    const { ctx, sources } = fakeContext();
    const { fetcher } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    await m.play('gate');
    const toForge = m.play('forge'); // still loading...
    expect(await m.play('gate')).toBe(true); // ...when the player is back in the gatehouse
    expect(await toForge).toBe(false);
    expect(m.playing).toBe('gate');
    expect(sources.filter((s) => s.loopEnd > 20)).toHaveLength(0); // the forge track never started
  });

  it('does not restart a track already playing, and fetches each file once', async () => {
    const { ctx, sources } = fakeContext();
    const { fetcher, asked } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    await m.play('gate');
    await m.play('gate');
    expect(sources).toHaveLength(2); // gate + combat
    expect(asked.filter((u) => u.endsWith('gate.ogg'))).toHaveLength(1);
    expect(asked.filter((u) => u.endsWith('loops.json'))).toHaveLength(1);
  });

  it('keeps only the buffers of the track that plays, and none once stopped', async () => {
    const { ctx } = fakeContext();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fakeFetch().fetcher);
    await m.play('gate');
    expect(m.cachedBufferIds.sort()).toEqual(['combat', 'gate']);
    await m.play('forge');
    expect(m.cachedBufferIds.sort()).toEqual(['combat', 'forge']);
    m.stop();
    expect(m.cachedBufferIds).toEqual([]);
  });

  it('supports beat-quantized intensity transitions and boss rate/gain boosting without stubbed playbackRate', async () => {
    const { ctx, gains } = fakeContext();
    const { fetcher } = fakeFetch();
    const m = new MusicTracks(ctx, {} as AudioNode, './', fetcher);
    await m.play('gate');
    m.setIntensity(1);
    expect(gains[1].target).toBeCloseTo(COMBAT_LEVEL);
    m.setBoss(1);
    expect(gains[1].target).toBeCloseTo(COMBAT_LEVEL);
    m.setBoss(2);
    expect(gains[1].target).toBeCloseTo(COMBAT_LEVEL * 1.15);
    m.setBoss(0);
    expect(gains[1].target).toBeCloseTo(COMBAT_LEVEL);
    m.setIntensity(0);
    expect(gains[1].target).toBe(0);
  });
});

describe('shipped music', () => {
  it('has a loop for every setting and for combat, inside its file', () => {
    const loops = JSON.parse(readFileSync('public/music/loops.json', 'utf8')) as Record<string, { lead: number; samples: number; rate: number; seconds: number }>;
    for (const id of [...AMBIENCES, 'combat']) {
      const l = loops[id];
      expect(l, id).toBeDefined();
      expect(l.rate, id).toBe(48000);
      expect(l.lead, id).toBeGreaterThan(0); // the wrap-around pad the player skips
      expect(l.seconds, id).toBeGreaterThanOrEqual(45);
      expect(l.samples / l.rate, id).toBeCloseTo(l.seconds, 2);
      // Opus at 96 kb/s: a file far smaller than its loop means it is truncated
      expect(statSync(`public/music/${id}.ogg`).size, id).toBeGreaterThan(l.seconds * 8000);
    }
  });

  it('ships nothing else: no audition takes left in public/music', () => {
    // everything there is precached by the app, so a forgotten take costs every player about a MB
    const wanted = [...AMBIENCES, 'combat'];
    expect(readdirSync('public/music').sort()).toEqual([...wanted.map((id) => `${id}.ogg`), 'loops.json'].sort());
    expect(Object.keys(JSON.parse(readFileSync('public/music/loops.json', 'utf8'))).sort()).toEqual([...wanted].sort());
  });
});
