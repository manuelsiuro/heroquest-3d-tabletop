import { useSyncExternalStore } from 'react';
import { clamp01 } from '../lib/math';
import { loadSettingsRaw, saveSettingsRaw } from './storage';

export const LANG_SETTINGS = ['auto', 'en', 'fr'] as const;
export const QUALITY_SETTINGS = ['auto', 'low', 'medium', 'high'] as const;
export const TEXT_SIZES = ['normal', 'large'] as const;
export type QualitySetting = (typeof QUALITY_SETTINGS)[number];

export interface Settings {
  lang: (typeof LANG_SETTINGS)[number];
  quality: QualitySetting;
  music: number;
  sfx: number;
  /** How loud the texts are read aloud (0: not at all). */
  voice: number;
  muted: boolean;
  reducedMotion: boolean;
  shake: boolean;
  shapes: boolean;
  fast: boolean;
  coach: boolean;
  /** The lesson about standing guard was given (or the player found it first). */
  guardTold: boolean;
  tapToConfirm: boolean;
  /** A finger on a foe first shows the odds; a second tap, or the button, strikes. */
  strikeConfirm: boolean;
  textSize: (typeof TEXT_SIZES)[number];
  /** The foes' plans show over their heads. */
  plans: boolean;
  /** The heroes say a line at the big moments (over their heads; aloud too, unless `voice` is 0). */
  voices: boolean;
}

const prefersReduced = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DEFAULTS: Settings = {
  lang: 'auto',
  quality: 'auto',
  music: 0.5,
  sfx: 0.8,
  voice: 0.9,
  muted: false,
  reducedMotion: false,
  shake: true,
  shapes: false,
  fast: false,
  coach: true,
  guardTold: false,
  tapToConfirm: false,
  strikeConfirm: true,
  textSize: 'normal',
  plans: true,
  voices: true,
};

/** The settings with a fixed set of values: a saved value outside it is dropped. */
const CHOICES: { [K in keyof Settings]?: readonly Settings[K][] } = { lang: LANG_SETTINGS, quality: QUALITY_SETTINGS, textSize: TEXT_SIZES };

/** Merges a saved object over the defaults, keeping only fields of the right type and known values. */
export function mergeSettings(raw: Partial<Settings>): Settings {
  const out = { ...DEFAULTS, reducedMotion: prefersReduced() } as Settings;
  for (const k of Object.keys(DEFAULTS) as Array<keyof Settings>) {
    const v = raw[k];
    const known = (CHOICES[k] as readonly unknown[] | undefined)?.includes(v) ?? true;
    if (v === undefined || typeof v !== typeof DEFAULTS[k] || !known || Number.isNaN(v)) continue;
    // the numbers are volumes, 0 to 1
    (out as unknown as Record<string, unknown>)[k] = typeof v === 'number' ? clamp01(v) : v;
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

/** Reloads settings from storage (e.g. after importing a JSON save backup). */
export function reloadSettings() {
  chosen = loadSettingsRaw();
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

function subscribeSettings(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}
