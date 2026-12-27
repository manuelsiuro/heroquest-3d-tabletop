// How French is written: the rules tests/i18n.test.ts holds the game's own texts to.

import type { LocaleText } from '../../src/scenario/pack';

const LETTERS = 'a-zA-ZéèêëàâäîïôöùûüçœæÉÈÊËÀÂÄÎÏÔÖÙÛÜÇŒÆ';
const APOSTROPHES = new RegExp(`([${LETTERS}])'([${LETTERS}])`, 'g');
const HAS_APOSTROPHE = new RegExp(`[${LETTERS}]'[${LETTERS}]`);

/** Curly apostrophes, and a narrow no-break space before a high mark. */
export const fixFrenchTypography = (s: string): string => s.replace(APOSTROPHES, '$1’$2').replace(/ ([!?;:])/g, '\u202f$1');

export const hasFrenchTypographyIssue = (s: string): boolean => HAS_APOSTROPHE.test(s) || / [!?;:]/.test(s);

/** The same text when there is nothing to put right. */
export const frenchFixed = (v: LocaleText): LocaleText => (hasFrenchTypographyIssue(v.fr) ? { ...v, fr: fixFrenchTypography(v.fr) } : v);
