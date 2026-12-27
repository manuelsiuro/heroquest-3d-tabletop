// A find's rule in words, every number taken from the rule itself (content/finds).
import { TOGETHER } from '../content/guard';
import { FINDS, type FindId } from '../content/finds/finds';
import type { Powers, UseRule, UseStep } from '../content/finds/powers';
import type { PowerPart } from '../engine/finds/compare';
import { t } from '../i18n';
import { tiles } from './creatureText';

const list = (xs: string[]) => xs.join(', ');

/** The numbers of a power's sentence (one number: `n`; the others say theirs). */
export function powerText([k, v]: PowerPart): string {
  if (k === 'proof') return t('power.proof', { ails: list(v.map((a) => t(`ail.${a}.name`).toLowerCase())) });
  if (k === 'school') return t('power.school', { school: t(`school.${v[0]}`), n: v[1] });
  if (typeof v !== 'number') return t(`power.${k}`);
  // a weight has its own sign
  return t(v < 0 ? `power.${k}.less` : `power.${k}`, { n: Math.abs(v), most: TOGETHER.most });
}

export const powerLines = (p: Powers): string[] => (Object.entries(p) as PowerPart[]).map(powerText);

function stepText(st: UseStep): string {
  switch (st[0]) {
    case 'bolt':
      return st[2] ? t('use.bolt.school', { n: st[1], school: t(`school.${st[2]}.name`) }) : t('use.bolt', { n: st[1] });
    case 'ground':
      return t('use.ground', { ground: t(`terrain.${st[1]}`).toLowerCase() });
    case 'tide':
      return t('use.tide', { n: Math.abs(st[1]) });
    case 'hurtAll':
    case 'cowAll':
    case 'banish':
    case 'blast':
      return t(`use.${st[0]}`, { n: st[1], r: tiles(st[2]) });
    case 'freezeAll':
    case 'smoke':
      return t(`use.${st[0]}`, { r: tiles(st[1]) });
    default:
      return t(`use.${st[0]}`, { n: (st[1] as number | undefined) ?? 1 });
  }
}

function useText(u: UseRule): string {
  const steps = u.steps.map(stepText).join(' ');
  const aim = u.aim === 'self' ? '' : `${t(`use.aim.${u.aim}`, { r: tiles(u.range ?? 6) })} `;
  return `${aim}${steps}${u.every ? ` ${t('use.every', { n: u.every })}` : ''}`;
}

/** What a find does, in full sentences. */
export function findText(id: FindId): string {
  const r = FINDS[id];
  if (r.kind === 'use') return useText(r.use);
  const text = powerLines(r.powers).join(' ');
  return r.kind === 'gem' ? `${t('find.gem', { gold: r.gold })} ${text}` : text;
}
