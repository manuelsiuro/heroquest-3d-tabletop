// The generated music (see music/README.md): one looping track per setting and the title, and a
// combat percussion loop that rises when foes are in sight. Tracks are Ogg Opus files in
// public/music with a short wrap-around pad; public/music/loops.json says where each loop starts
// and how long it is, and only that inner part is looped, so the seam is seamless.
//
// Everything here is optional: a setting without a track, a file that fails to load or a browser
// that cannot decode it leaves the synth background (soundscape.ts) playing at its full level.

export interface LoopInfo {
  /** Where the loop starts in the file, in samples at `rate`. */
  lead: number;
  /** The loop's length, in samples at `rate`. */
  samples: number;
  rate: number;
}

/** Seconds to cross-fade from one setting's track to the next. */
const FADE = 3;
/** A track's level against the music bus (the loops are normalised to -18 LUFS). */
export const TRACK_LEVEL = 0.8;
/** The combat percussion at full intensity. */
export const COMBAT_LEVEL = 0.6;
/** The combat layer's loop id in loops.json. */
export const COMBAT = 'combat';

interface Voice {
  id: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export class MusicTracks {
  private manifest: Promise<Record<string, LoopInfo>> | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private voice: Voice | null = null;
  private combat: Voice | null = null;
  private intensity = 0;
  private boss = 0;
  private voiceStart = 0;
  /** Bumped by every play() and stop(), so a slow load cannot start a track no longer wanted. */
  private ticket = 0;

  constructor(
    private ctx: BaseAudioContext,
    private out: AudioNode,
    private base: string = import.meta.env.BASE_URL,
    private fetcher: typeof fetch = (...a) => fetch(...a)
  ) {}

  private loops(): Promise<Record<string, LoopInfo>> {
    this.manifest ??= this.fetcher(`${this.base}music/loops.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
    return this.manifest;
  }

  private buffer(id: string): Promise<AudioBuffer | null> {
    let b = this.buffers.get(id);
    if (!b) {
      b = this.fetcher(`${this.base}music/${id}.ogg`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((bytes) => this.ctx.decodeAudioData(bytes))
        .catch(() => {
          this.buffers.delete(id);
          return null;
        });
      this.buffers.set(id, b);
    }
    return b;
  }

  private start(id: string, buf: AudioBuffer, info: LoopInfo, level: number, fadeIn: number): Voice {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = info.lead / info.rate;
    src.loopEnd = (info.lead + info.samples) / info.rate;
    const gain = c.createGain();
    const t = c.currentTime;
    // the param's own value, not only a scheduled 0: a gain starts at 1, and setIntensity cancels
    // the schedule, which would otherwise bring the combat drums in at full level with every track
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + fadeIn);
    src.connect(gain).connect(this.out);
    src.start(t, src.loopStart);
    return { id, src, gain };
  }

  private release(v: Voice | null, fade = FADE) {
    if (!v) return;
    const t = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + fade);
    v.src.stop(t + fade + 0.05);
  }

  /** The setting's track is playing (or already was). */
  get playing(): string | null {
    return this.voice?.id ?? null;
  }

  /** True when the combat loop is ready to take over from the synth drums. */
  get hasCombat(): boolean {
    return this.combat != null;
  }

  /** Ids of decoded AudioBuffers currently retained in memory. */
  get cachedBufferIds(): string[] {
    return [...this.buffers.keys()];
  }

  /**
   * Cross-fades to the track of a setting. Resolves true once it plays, false when the setting has
   * no track, its file cannot be loaded or decoded, or another call came in meanwhile.
   */
  async play(id: string): Promise<boolean> {
    // take the ticket first: asking for the track already playing must still cancel a switch
    // that is loading (gate -> forge -> back to gate before the forge track arrived)
    const ticket = ++this.ticket;
    if (this.voice?.id === id) return true;
    const loops = await this.loops();
    const info = loops[id];
    if (!info) {
      if (ticket === this.ticket) {
        this.fadeOut();
        this.buffers.clear();
      }
      return false;
    }
    const [buf] = await Promise.all([this.buffer(id), loops[COMBAT] ? this.buffer(COMBAT) : null]);
    if (ticket !== this.ticket) return false;
    if (!buf) {
      this.fadeOut();
      return false;
    }
    this.release(this.voice);
    this.voiceStart = this.ctx.currentTime;
    this.voice = this.start(id, buf, info, TRACK_LEVEL, this.voice ? FADE : 1.5);
    this.applyBossRate(this.boss);
    const drums = loops[COMBAT] ? await this.buffer(COMBAT) : null;
    if (ticket === this.ticket && drums && !this.combat) {
      this.combat = this.start(COMBAT, drums, loops[COMBAT], 0, 0.01);
      this.applyBossRate(this.boss);
      this.setIntensity(this.intensity);
    }
    // keep decoded audio for what plays (and the combat loop) only: a track is tens of MB decoded
    for (const k of [...this.buffers.keys()]) if (k !== id && k !== COMBAT) this.buffers.delete(k);
    return true;
  }

  /** Snaps transitions to the next 0.5 s beat grid point relative to when the track started. */
  private nextBeatTime(now: number): number {
    const grid = 0.5;
    if (this.voiceStart <= 0 || now < this.voiceStart) return now;
    const elapsed = now - this.voiceStart;
    const rem = grid - (elapsed % grid);
    return rem < 0.04 ? now : now + Math.min(grid, rem);
  }

  private applyBossRate(level: number) {
    const t = this.ctx.currentTime;
    const rate = level >= 2 ? 1.08 : level === 1 ? 1.04 : 1.0;
    this.voice?.src.playbackRate?.setTargetAtTime(rate, t, 1.2);
    this.combat?.src.playbackRate?.setTargetAtTime(rate, t, 1.2);
  }

  /** 0 = exploring, 1 = foes in sight. Transitions snap to the next beat grid point. */
  setIntensity(v: number) {
    this.intensity = v;
    if (!this.combat) return;
    const g = this.combat.gain.gain;
    const t = this.ctx.currentTime;
    const tBeat = this.nextBeatTime(t);
    const boost = this.boss >= 2 ? 1.15 : 1;
    g.cancelScheduledValues(t);
    // in quickly on the beat when foes appear, out slowly after the fight
    g.setTargetAtTime(v * COMBAT_LEVEL * boost, tBeat, v > 0 ? 0.35 : 2.2);
  }

  /** 0 = normal, 1 = boss engaged, 2 = Boss Phase 2. */
  setBoss(level: number) {
    const lv = Math.max(0, Math.min(2, Math.round(level)));
    this.boss = lv;
    this.applyBossRate(lv);
    if (this.combat && this.intensity > 0) this.setIntensity(this.intensity);
  }

  private fadeOut() {
    this.release(this.voice);
    this.voice = null;
    this.release(this.combat);
    this.combat = null;
  }

  stop() {
    this.ticket++;
    this.fadeOut();
    this.buffers.clear();
  }
}
