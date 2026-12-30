import { useSyncExternalStore } from 'react';
import { getLang, langRevision, onLang, type Lang } from '../i18n';

/** Re-renders the component when the language or loaded locale table changes. */
export function useLang(): Lang {
  useSyncExternalStore(onLang, langRevision, langRevision);
  return getLang();
}
