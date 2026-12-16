import { useSyncExternalStore } from 'react';
import { loadSettingsRaw, saveSettingsRaw } from './storage';

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  lang: 'auto' | 'en' | 'fr';
  quality: QualitySetting;
  music: number;
  sfx: number;
  muted: boolean;
  reducedMotion: boolean;
  shake: boolean;
  shapes: boolean;
  fast: boolean;
  coach: boolean;
}

const prefersReduced = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DEFAULTS: Settings = {
  lang: 'auto',
  quality: 'auto',
  music: 0.5,
  sfx: 0.8,
  muted: false,
  reducedMotion: false,
  shake: true,
  shapes: false,
  fast: false,
  coach: true,
};

/** Merges a saved object over the defaults, keeping only fields of the right type. */
export function mergeSettings(raw: Partial<Settings>): Settings {
  const out = { ...DEFAULTS, reducedMotion: prefersReduced() } as Settings;
  for (const k of Object.keys(DEFAULTS) as Array<keyof Settings>) {
    const v = raw[k];
    if (v !== undefined && typeof v === typeof DEFAULTS[k]) (out as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}

// Only the fields the player changed are saved, so the defaults that follow the
// system (reduced motion) keep following it until the player picks a value.
let chosen: Partial<Settings> = loadSettingsRaw();
let current: Settings = mergeSettings(chosen);
const listeners = new Set<() => void>();

export const getSettings = () => current;

function publish() {
  current = mergeSettings(chosen);
  listeners.forEach((f) => f());
}

export function updateSettings(patch: Partial<Settings>) {
  chosen = { ...chosen, ...patch };
  saveSettingsRaw(chosen);
  publish();
}

/** Back to the defaults (the language is kept). */
export function resetSettings() {
  chosen = chosen.lang ? { lang: chosen.lang } : {};
  saveSettingsRaw(chosen);
  publish();
}

if (typeof matchMedia === 'function') {
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
    if (chosen.reducedMotion === undefined) publish();
  });
}

export function subscribeSettings(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}
