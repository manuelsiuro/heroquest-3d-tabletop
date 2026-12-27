// The game's own texts, by key: the editor looks up keys it puts together, which the typed tables do not know.

import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import type { LocaleText } from '../../src/scenario/pack';

export const EN = en as Record<string, string>;
export const FR = fr as Record<string, string>;

export const gameText = (key: string): LocaleText | undefined => (Object.hasOwn(EN, key) ? { en: EN[key], fr: FR[key] ?? '' } : undefined);
