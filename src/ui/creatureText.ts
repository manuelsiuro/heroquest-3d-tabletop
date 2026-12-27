// A catalogue creature's rule in words, every number taken from the rule itself (content/bestiary).
import type { Ail, Mark, SigStep, Signature, Traits } from '../content/bestiary/traits';
import { AIL_ROUNDS } from '../content/bestiary/traits';
import { t, getLang } from '../i18n';

export const tiles = (n: number) => t('gap.tiles', { n });
const every = (n: number) => t('trait.every', { n });
const kind = (id: string) => t(`monster.${id}`);
const ail = (a: Ail, n: number, r: number) => t(`ail.${a}.what`, { n, r, rounds: t('ail.rounds', { n: r }) });
const school = (s: string) => t(`school.${s}.name`);

/** The numbers each trait's sentence quotes. */
const PARAMS: { [K in keyof Traits]-?: (v: NonNullable<Traits[K]>) => Record<string, string | number> } = {
  regen: (n) => ({ n }),
  breath: ([n, r, e]) => ({ n, r: tiles(r), every: every(e) }),
  summon: ([k, e, max]) => ({ kind: kind(k), every: every(e), n: max }),
  mend: ([n, r, e]) => ({ n, r: tiles(r), every: every(e) }),
  hex: ([a, n, rounds, r, e]) => ({ ail: ail(a, n, rounds), r: tiles(r), every: every(e) }),
  gaze: ([r, e]) => ({ r: tiles(r), every: every(e) }),
  pull: ([r, e]) => ({ r: tiles(r), every: every(e) }),
  blink: ([r, e]) => ({ r: tiles(r), every: every(e) }),
  charge: ([steps, n]) => ({ steps, n }),
  flurry: (n) => ({ n: n + 1 }),
  sweep: () => ({}),
  rally: ([n, r]) => ({ n, r: tiles(r) }),
  bulwark: ([n, r]) => ({ n, r: tiles(r) }),
  gloom: ([n, r]) => ({ n, r: tiles(r) }),
  poison: (r) => ({ ail: ail('poison', 1, r) }),
  burn: (r) => ({ ail: ail('burn', 1, r) }),
  slow: (n) => ({ ail: ail('slow', n, AIL_ROUNDS) }),
  weaken: (n) => ({ ail: ail('weak', n, AIL_ROUNDS) }),
  sunder: (n) => ({ ail: ail('sunder', n, AIL_ROUNDS) }),
  root: () => ({}),
  leech: (n) => ({ n }),
  rob: (n) => ({ n }),
  pilfer: () => ({}),
  tide: (n) => ({ n }),
  finish: ([body, n]) => ({ body, n }),
  thorns: (n) => ({ n }),
  hide: (n) => ({ n }),
  ward: ([s, n]) => ({ school: school(s), n }),
  weak: (s) => ({ school: school(s) }),
  split: (n) => ({ n }),
  dodge: (n) => ({ n }),
  slip: (n) => ({ n }),
  rage: ([body, n]) => ({ body, n }),
  cover: (n) => ({ n }),
  burst: ([n, r]) => ({ n, r: tiles(r) }),
  brood: ([k, n]) => ({ kind: kind(k), n }),
  leaves: (g) => ({ ground: t(`terrain.${g}`).toLowerCase() }),
  curse: ([a, n, r]) => ({ ail: ail(a, n, r) }),
  second: (n) => ({ n }),
  flies: () => ({}),
  trail: (g) => ({ ground: t(`terrain.${g}`).toLowerCase() }),
  ambush: () => ({}),
  swims: (n) => ({ n }),
  hunts: ([c, n]) => ({ hero: t(`hero.${c}.class`).toLowerCase(), n }),
  lone: (n) => ({ n }),
  night: (n) => ({ n }),
  scent: (n) => ({ n }),
};

/** One sentence a trait, in the rule's order. */
export function traitLines(traits: Traits): string[] {
  return (Object.keys(traits) as Array<keyof Traits>).map((k) => {
    const params = (PARAMS[k] as (v: unknown) => Record<string, string | number>)(traits[k]);
    return t(`trait.${k}`, params);
  });
}

function stepText(st: SigStep): string {
  switch (st[0]) {
    case 'ail':
      return t('step.ail', { ail: ail(st[1], st[2], st[3]) });
    case 'ground':
      return t(`step.ground.${st[1]}`);
    case 'call':
      return t('step.call', { kind: kind(st[1]), n: st[2] });
    default:
      return t(`step.${st[0]}`, { n: (st[1] as number | undefined) ?? 1 });
  }
}

/** The steps of a move, in order. */
export const stepsText = (sg: Signature): string => sg.steps.map(stepText).join(t('sig.sep'));

/** What a move's mark takes in, and how to answer it. */
export const markText = ([kind, n]: Mark): string => t(`omen.mark.${kind}`, { n: tiles((n as number | undefined) ?? 1) });

/** A signature move: "Name (every 3 rounds, every hero in sight within 6 tiles): …". */
export const signatureText = (sg: Signature): string =>
  t(sg.mark ? 'sig.told' : 'sig.text', { name: sg.name[getLang()], every: every(sg.every), aim: t(`sig.aim.${sg.aim}`, { r: tiles(sg.range) }), steps: stepsText(sg), mark: sg.mark ? markText(sg.mark) : '' });
