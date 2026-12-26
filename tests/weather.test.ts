import { describe, expect, it } from 'vitest';
import { weatherOf, weatherOn, weatherOver } from '../src/content/world/weather';
import { atHour, BIOME_DEFS, underWeather } from '../src/render/biomes';

const DAYS = Array.from({ length: 200 }, (_, i) => i + 1);

describe('the weather over the vale', () => {
  it('goes by the day alone, starts clear and brings every kind', () => {
    expect(weatherOf(1)).toBe('clear');
    expect(DAYS.map(weatherOf)).toEqual(DAYS.map(weatherOf));
    expect(new Set(DAYS.map(weatherOf))).toEqual(new Set(['clear', 'mist', 'rain', 'snow']));
  });

  it('rain is snow in the peaks, and snow stays up there', () => {
    expect(DAYS.some((d) => weatherOn(d, 'peaks') === 'rain')).toBe(false);
    for (const land of ['forest', 'streets', 'village'] as const) expect(DAYS.some((d) => weatherOn(d, land) === 'snow')).toBe(false);
  });

  it('is over the vale\'s boards only', () => {
    const wet = DAYS.find((d) => weatherOf(d) === 'rain')!;
    expect(['vale.wolves@3', 'vale.wolves@5+', 'wild.forest@4.77'].map((id) => weatherOver(id, 'forest', wet))).toEqual(['rain', 'rain', 'rain']);
    expect([weatherOver('ashgate', 'gate', wet), weatherOver('custom.1', 'forest', wet)]).toEqual([undefined, undefined]);
  });

  it('changes only open-air settings, and only when it is not clear', () => {
    const gate = BIOME_DEFS.gate;
    expect(underWeather(gate, 'rain')).toBe(gate);
    const wood = atHour(BIOME_DEFS.forest, 1);
    expect(underWeather(wood, 'clear')).toBe(wood);
    expect(underWeather(wood, 'rain')).toMatchObject({ air: 'rain', outside: 'land', lamp: wood.lamp });
  });
});
