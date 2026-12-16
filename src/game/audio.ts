class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.12,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  diceRoll() {
    this.tone(240, 0.06, 'square', 0.05, 0, 140);
    this.tone(310, 0.06, 'triangle', 0.06, 0.06, 180);
    this.tone(270, 0.08, 'square', 0.05, 0.12, 120);
  }

  step() {
    this.tone(145, 0.06, 'sine', 0.06, 0, 80);
  }

  doorOpen() {
    this.tone(120, 0.25, 'sawtooth', 0.07, 0, 88);
    this.tone(190, 0.14, 'triangle', 0.05, 0.1, 220);
  }

  swordHit() {
    this.tone(520, 0.11, 'sawtooth', 0.09, 0, 140);
    this.tone(180, 0.16, 'triangle', 0.12, 0.03, 60);
  }

  shieldBlock() {
    this.tone(680, 0.12, 'sine', 0.08, 0, 420);
    this.tone(920, 0.09, 'triangle', 0.06, 0.02, 740);
  }

  spellCast() {
    this.tone(330, 0.18, 'sine', 0.08, 0, 660);
    this.tone(495, 0.22, 'triangle', 0.07, 0.08, 880);
    this.tone(740, 0.24, 'sine', 0.06, 0.16, 520);
  }

  chestOpen() {
    this.tone(440, 0.12, 'triangle', 0.09, 0);
    this.tone(554, 0.12, 'triangle', 0.09, 0.09);
    this.tone(659, 0.22, 'triangle', 0.1, 0.18);
  }

  trapSpring() {
    this.tone(260, 0.18, 'sawtooth', 0.1, 0, 75);
    this.tone(110, 0.24, 'square', 0.08, 0.05, 45);
  }

  victory() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => this.tone(n, 0.28, 'triangle', 0.1, idx * 0.12));
  }

  defeat() {
    const notes = [293.66, 261.63, 220, 164.81];
    notes.forEach((n, idx) => this.tone(n, 0.3, 'sawtooth', 0.07, idx * 0.16));
  }
}

export const soundFX = new SoundEngine();
