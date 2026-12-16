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

let current: Settings = mergeSettings(loadSettingsRaw());
const listeners = new Set<() => void>();

export const getSettings = () => current;

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  saveSettingsRaw(current);
  listeners.forEach((f) => f());
}

export function subscribeSettings(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}
