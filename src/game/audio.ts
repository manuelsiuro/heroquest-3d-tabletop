// Procedural audio: every effect (sounds.ts) is synthesised with Web Audio. The background is
// the synth soundscape (soundscape.ts) with a generated music track over it when
// the setting has one (music.ts, files in public/music).
// Buses: master → music (the background), sfx and voice (spoken lines, voice.ts). The
// background ducks under fanfares and while a line is spoken; fanfares (fanfares.ts) play one at a time, on a
// bus of their own that is lowered under a spoken line too. Effects and the background share one dark
// vault reverb.

import type { Ambience } from './ambience/presets';
import { createFanfares, FANFARES } from './fanfares';
import { MusicTracks } from './music';
import { SOUNDS, type HissOptions, type Kit, type ToneOptions } from './sounds';
import { darkReverb, Soundscape } from './soundscape';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private musicSend!: GainNode;
  private sfx!: GainNode;
  private duck!: GainNode;
  /** Down while a line is spoken (a fanfare's `duck` comes and goes on its own). */
  private hush!: GainNode;
  /** The fanfares, down while a line is spoken. */
  private tunes!: GainNode;
  private voice!: GainNode;
  /** The spoken lines that sound now: the background comes back up after the last. */
  private speaking = 0;
  private noise!: AudioBuffer;
  private reverb!: ConvolverNode;
  private wet!: GainNode;
  /** Where the effect being built goes when it is not straight to the effects: its panner, or the fanfares. */
  private side: AudioNode | null = null;
  /** Seconds the effect being built waits: a fanfare behind another. */
  private late = 0;
  private fanfare = createFanfares();
  private kit: Kit = {
    tone: (freq, dur, o) => this.tone(freq, dur, o),
    hiss: (dur, o) => this.hiss(dur, o),
    chord: (freqs, dur, o = {}) => freqs.forEach((f, i) => this.tone(f, dur, { ...o, delay: (o.delay ?? 0) + i * 0.02 })),
    duck: (sec) => this.duckFor(sec),
    collapse: () => this.setCollapse(true),
  };
  private scape: Soundscape | null = null;
  private tracks: MusicTracks | null = null;
  private timer: number | null = null;
  private vol = { music: 0.5, sfx: 0.8, voice: 0.9, muted: false };
  /** The background asked for; it starts as soon as the browser lets audio run. */
  private wanted: Ambience | null = null;
  private intensity = 0;
  private dread = 0;
  private boss = 0;
  private collapse = false;

  /** True once the browser lets the audio context run. */
  get running() {
    return this.ctx?.state === 'running';
  }

  /** Must be called from a user gesture the first time. */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.build();
      // nothing plays while the page is hidden; it comes back with the page
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else void this.ctx.resume().catch(() => {});
      });
    }
    // 'suspended', or 'interrupted' after a phone call on iOS
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume().catch(() => {});
    if (this.wanted) this.startMusic(this.wanted);
  }

  private build() {
    const c = this.ctx!;
    this.master = c.createGain();
    this.master.connect(c.destination);
    this.music = c.createGain();
    this.duck = c.createGain();
    this.hush = c.createGain();
    this.music.connect(this.duck).connect(this.hush).connect(this.master);
    this.voice = c.createGain();
    this.voice.connect(this.master);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.tunes = c.createGain();
    this.tunes.connect(this.sfx);
    // white noise buffer
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.reverb = c.createConvolver();
    this.reverb.buffer = darkReverb(c);
    this.wet = c.createGain();
    this.wet.gain.value = 0.3;
    this.reverb.connect(this.wet).connect(this.master);
    // the background's reverb sends follow the music volume
    this.musicSend = c.createGain();
    this.musicSend.connect(this.reverb);
    this.scape = new Soundscape(c, this.music, this.musicSend);
    this.tracks = new MusicTracks(c, this.music);
    this.applyVolumes();
  }

  setVolumes(music: number, sfx: number, muted: boolean) {
    this.vol = { ...this.vol, music, sfx, muted };
    this.applyVolumes();
    // a silent background is not worth synthesising
    if (this.silent) this.haltMusic();
    else if (this.wanted) this.startMusic(this.wanted);
  }

  setVoice(voice: number) {
    this.vol.voice = voice;
    this.applyVolumes();
  }

  /** Plays a spoken line's file over a lowered background. Resolves to what stops it, or null when it cannot be decoded. */
  async speak(bytes: ArrayBuffer, onEnd: () => void): Promise<(() => void) | null> {
    const c = this.ctx;
    if (!c) return null;
    const buffer = await c.decodeAudioData(bytes).catch(() => null);
    if (!buffer) return null;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const out = c.createGain();
    src.connect(out).connect(this.voice);
    this.speaking++;
    this.hush.gain.setTargetAtTime(0.35, c.currentTime, 0.15);
    this.tunes.gain.setTargetAtTime(0.4, c.currentTime, 0.1);
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      // (a line given up while it was decoded ends as the next one is already read)
      if (--this.speaking) return;
      this.hush.gain.setTargetAtTime(1, c.currentTime, 0.5);
      this.tunes.gain.setTargetAtTime(1, c.currentTime, 0.5);
    };
    src.onended = () => {
      done();
      onEnd();
    };
    src.start();
    return () => {
      done();
      src.onended = null;
      // a short fade: cut dead, a voice clicks
      out.gain.setTargetAtTime(0, c.currentTime, 0.03);
      src.stop(c.currentTime + 0.15);
    };
  }

  private get silent() {
    return this.vol.muted || this.vol.music <= 0;
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.muted ? 0 : 1, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * MUSIC_LEVEL, t, 0.1);
    this.musicSend.gain.setTargetAtTime(this.vol.music * MUSIC_LEVEL, t, 0.1);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.voice.gain.setTargetAtTime(this.vol.voice, t, 0.05);
  }

  // ---------------------------------------------------------------- building blocks

  private tone(freq: number, dur: number, o: ToneOptions = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + this.late + (o.delay ?? 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * o.slide), t + dur);
    const v = o.vol ?? 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.008));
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
    g.connect(this.side ?? this.sfx);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.reverb);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hiss(dur: number, o: HissOptions = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + this.late + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.freq ?? 1200, t);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, (o.freq ?? 1200) * o.sweep), t + dur);
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.side ?? this.sfx);
    if (o.rev) {
      const s = c.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.reverb);
    }
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private duckFor(sec: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + this.late;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(0.25, t, 0.05);
    this.duck.gain.setTargetAtTime(1, t + sec, 0.6);
  }

  // ---------------------------------------------------------------- effects

  play(name: string, pan = 0) {
    if (!FANFARES[name]) return this.panned(pan, 4500, () => SOUNDS[name]?.(this.kit));
    if (!this.ctx || this.vol.muted) return;
    const wait = this.fanfare(name, this.ctx.currentTime);
    if (wait === null) return;
    this.side = this.tunes;
    this.late = wait;
    try {
      SOUNDS[name](this.kit);
    } finally {
      this.side = null;
      this.late = 0;
    }
  }

  /** Stereo-panned physical die bounce clack synced to the 3D dice tray impacts. */
  playDiceClack(intensity: number, pan = 0, kind: 'hero' | 'foe' | 'd6' = 'hero') {
    const k = Math.max(0.12, Math.min(1, intensity));
    const r = Math.random;
    this.panned(pan, 500, () => {
      const pitch = kind === 'hero' ? 1.08 : kind === 'foe' ? 0.78 : 0.94;
      this.hiss(0.028 + k * 0.015, { freq: (2600 + r() * 900) * pitch, q: 4.5, vol: 0.15 * k });
      this.tone((390 + r() * 110) * pitch, 0.035 + k * 0.015, { type: 'triangle', vol: 0.11 * k, slide: 0.72 });
      this.tone((1450 + r() * 450) * pitch, 0.025, { type: 'sine', vol: 0.045 * k });
    });
  }

  /** Builds an effect on its side (-1 left to 1 right); its panner is let go after `tail` ms. */
  private panned(pan: number, tail: number, build: () => void) {
    if (!this.ctx || this.vol.muted) return;
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      panner.connect(this.sfx);
      this.side = panner;
      window.setTimeout(() => panner.disconnect(), tail);
    }
    try {
      build();
    } finally {
      this.side = null;
    }
  }

  // ---------------------------------------------------------------- background

  /**
   * The background of a quest or of the menus, with every layer it plays with: nothing is left
   * over from the last one (the menus after a quest are calm, with no tide drone or collapse).
   */
  setScene(amb: Ambience, o: { intensity?: number; dread?: number; collapse?: boolean; boss?: number } = {}) {
    this.intensity = o.intensity ?? 0;
    this.dread = o.dread ?? 0;
    this.boss = o.boss ?? 0;
    this.collapse = o.collapse ?? false;
    this.startMusic(amb);
  }

  /** Starts the background of a setting, or cross-fades to it, with the layers it has now. */
  startMusic(amb: Ambience) {
    this.wanted = amb;
    if (!this.ctx || !this.scape || this.silent) return;
    // a collapse layer belongs to its setting: another one builds its own
    if (this.scape.ambience !== amb) this.scape.setCollapse(false);
    this.scape.start(amb);
    this.scape.setIntensity(this.intensity);
    this.scape.setDread(this.dread);
    this.scape.setBoss(this.boss);
    this.scape.setCollapse(this.collapse);
    // the setting's generated track, if it has one; until it plays (or if it cannot) the synth carries it
    const tracks = this.tracks;
    tracks?.setIntensity(this.intensity);
    tracks?.setBoss(this.boss);
    if (tracks && tracks.playing !== amb) {
      void tracks.play(amb).then((ok) => {
        if (this.wanted !== amb) return;
        if (ok && tracks.playing === amb) this.scape?.setMusic(true, tracks.hasCombat);
        else if (!ok && tracks.playing == null) this.scape?.setMusic(false, false);
      });
    }
    if (this.timer == null) {
      const tick = () => {
        if (this.ctx && this.ctx.state === 'running') this.scape?.schedule(this.ctx.currentTime + 1.5);
      };
      this.timer = window.setInterval(tick, 200);
      tick();
    }
  }

  stopMusic() {
    this.wanted = null;
    this.haltMusic();
  }

  private haltMusic() {
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.scape?.stop();
    this.scape?.setMusic(false, false);
    this.tracks?.stop();
  }

  /** 0 = exploring, 1 = foes in sight. */
  setIntensity(v: number) {
    this.intensity = v;
    this.scape?.setIntensity(v);
    this.tracks?.setIntensity(v);
  }

  /** A collapse under way (a hall coming down): a tense layer over the background. */
  private setCollapse(on: boolean) {
    this.collapse = on;
    this.scape?.setCollapse(on);
  }

  /** The Ash Tide's level (0–3): a darker drone under the background as it rises. */
  setDread(level: number) {
    this.dread = level;
    this.scape?.setDread(level);
  }

  /** Boss encounter intensity (0 = none, 1 = engaged, 2 = Phase 2). */
  setBoss(level: number) {
    const lv = Math.max(0, Math.min(2, Math.round(level)));
    this.boss = lv;
    this.scape?.setBoss(lv);
    this.tracks?.setBoss(lv);
  }
}

/** The background's level at full music volume. */
const MUSIC_LEVEL = 0.9;

export const audio = new AudioEngine();
