import type { LocaleText } from '../../../editor/core/types';
import { getLang } from '../../i18n';

/** A pack's words in the player's language, or in the one it was written in. */
export const said = (x: LocaleText | undefined): string => (x ? x[getLang()] || x.en || x.fr : '');
