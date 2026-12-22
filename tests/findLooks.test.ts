// What the finds show as they are used (render/fx/findLooks.ts): every usable one has a look of its own,
// an effect to see, a model to hold or throw, and sounds the game can play.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../src/content/catalogue';
import { FINDS, FIND_IDS, type FindId } from '../src/content/finds/finds';
import type { UseStep } from '../src/content/finds/powers';
import { findLook, hasLook, missileOf, STEP_LOOKS, stepLook, stepReach } from '../src/render/fx/findLooks';
import { ITEM_FX } from '../src/render/fx/items';
import { TINTS } from '../src/render/fx/tints';

const stepsOf = (id: FindId): UseStep[] => {
  const r = FINDS[id];
  return r.kind === 'use' ? r.use.steps : [];
};
const USABLE = FIND_IDS.filter((id) => FINDS[id].kind === 'use');
/** The effects a use shows: its missile, a blink's two, or each step's. */
const shown = (id: FindId) =>
  stepsOf(id).flatMap((s) => (s[0] === 'bolt' ? [missileOf(id, s[2]).fx] : s[0] === 'blink' ? ['vanish' as const, 'appear' as const] : [stepLook(id, s).fx ?? []].flat()));

describe('what a used find shows', () => {
  it.each(USABLE)('%s has a look, an effect and a model', (id) => {
    expect(hasLook(id)).toBe(true);
    expect(TINTS[findLook(id).tint]).toBeDefined();
    const fx = shown(id);
    expect(fx.length).toBeGreaterThan(0);
    for (const k of fx) expect(ITEM_FX[k], k).toBeDefined();
    expect(existsSync(`public/relics/${id}.glb`)).toBe(true);
  });

  it('only usable finds have one, and no two in a family look the same', () => {
    for (const id of FIND_IDS) if (hasLook(id)) expect(USABLE, id).toContain(id);
    const family = new Map(CATALOGUE.map((e) => [e.id, e.family]));
    const seen = new Map<string, string>();
    for (const id of USABLE) {
      const key = [family.get(id), findLook(id).tint, ...shown(id)].join(' ');
      expect(seen.get(key), `${id}: ${key}`).toBeUndefined();
      seen.set(key, id);
    }
  });

  it('a find with no look of its own still shows its steps', () => {
    for (const look of Object.values(STEP_LOOKS)) expect(TINTS[look.tint]).toBeDefined();
    expect(findLook('oathblade').tint).toBe('gold');
  });

  it('missiles are thrown, wands shoot by their school, a bottle for a foe is thrown', () => {
    expect(missileOf('greyfletch_dart', null).fx).toBe('thrown');
    expect(missileOf('forkspark_dart', 'storm').fx).toBe('thrown');
    expect(missileOf('borers_wand', null).fx).toBe('force');
    expect(missileOf('cinder_wand', 'ember').fx).toBe('ember');
    expect(missileOf('drippers_wand', 'grove').fx).toBe('acid');
    expect(missileOf('rootgrown_wand', 'grove').fx).toBe('thorns');
    expect(findLook('lodestone_bottle').handling).toBe('throw');
    expect(findLook('menders_flask').handling).toBe('drink');
    expect(stepReach(['hurtAll', 1, 3])).toBe(3);
    expect(stepReach(['freezeAll', 2])).toBe(2);
  });

  it('every sound is one the game makes', () => {
    const audio = readFileSync('src/game/audio.ts', 'utf8');
    const sounds = USABLE.flatMap((id) => stepsOf(id).map((s) => (s[0] === 'bolt' ? missileOf(id, s[2]).sound : stepLook(id, s).sound)));
    for (const s of new Set([...sounds, 'item_drink', 'item_raise', 'item_vanish'])) if (s) expect(audio, s).toContain(`case '${s}':`);
  });
});
