// What the app does for every screen: the settings at work, the first tap that lets audio run, the
// sound of a hovered control.
import { useEffect } from 'react';
import { audio } from '../../game/audio';
import { getSettings, type Settings } from '../../game/settings';
import { voice } from '../../game/voice';
import { setLang } from '../../i18n';

/** Each setting's global effect runs only when that setting changes. */
export function useSettingsAtWork(settings: Settings) {
  useEffect(() => {
    // (its words out of reach, offline: the language stays as it is)
    setLang(settings.lang).catch(() => {});
  }, [settings.lang]);
  useEffect(() => {
    audio.setVolumes(settings.music, settings.sfx, settings.muted);
  }, [settings.music, settings.sfx, settings.muted]);
  useEffect(() => {
    audio.setVoice(settings.voice);
    voice.enable(settings.voice > 0 && !settings.muted);
  }, [settings.voice, settings.muted]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);
  }, [settings.reducedMotion]);
  useEffect(() => {
    document.documentElement.dataset.textSize = settings.textSize;
  }, [settings.textSize]);
}

/** A faint scrape when a mouse passes onto a forged control (not on touch: there is no hover). */
export function useHoverSound() {
  useEffect(() => {
    let last = 0;
    let current: Element | null = null;
    const on = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest?.('.f-btn, .f-menu-item, .title-way, .title-small, .f-choice, .f-tab, .f-slot');
      if (el === current) return;
      current = el ?? null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      const now = performance.now();
      if (now - last < 70) return;
      last = now;
      audio.play('hover');
    };
    window.addEventListener('pointerover', on);
    return () => window.removeEventListener('pointerover', on);
  }, []);
}

/** The first gesture unlocks audio. */
export function useAudioUnlock() {
  useEffect(() => {
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      // stays on for the whole visit: the context can stop again later (a call, a hidden tab)
      if (audio.running) return;
      audio.unlock();
      const { music, sfx, muted } = getSettings();
      audio.setVolumes(music, sfx, muted);
    };
    // pointerup/touchend/click are user activations on touch screens (pointerdown is not),
    // so keep listening until the audio context is actually running
    for (const ev of events) window.addEventListener(ev, unlock);
    return () => {
      for (const ev of events) window.removeEventListener(ev, unlock);
    };
  }, []);
}
