import { useSyncExternalStore } from 'react';

/**
 * Installing the game as an app. Players don't find the browser's own install on their own
 * (testers said a game "can't be installed" while Chrome saw nothing wrong with it), so the
 * title shows an Install button until the game runs installed. Chrome, Edge and Samsung
 * Internet have an install dialog (`beforeinstallprompt`, caught early by index.html: it can
 * fire before this bundle loads); everywhere else the button shows the steps for the browser
 * the player is in (`installWay`). Rename `__ashenInstall` with the game, here and in index.html.
 */

/** Chrome's install event (not in TypeScript's DOM types). */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * How this browser installs the game:
 * - `prompt`: its own install dialog, ready to open;
 * - `ios`: Safari on an iPhone or iPad (Share, then Add to Home Screen);
 * - `iosOther`: Chrome, Edge or Firefox on an iPhone or iPad (the same, from their Share button);
 * - `inApp`: a page opened inside another app (WhatsApp, Instagram…), which can't install: open it in the browser first;
 * - `android`: an Android browser without the dialog (Firefox, a custom tab, the dialog already dismissed): its menu;
 * - `macSafari`: Safari on a Mac (File, then Add to Dock);
 * - `firefox`: Firefox on a computer, which doesn't install web apps;
 * - `desktop`: Chrome or Edge on a computer without the dialog yet: the icon in the address bar or the menu.
 */
export type InstallWay = 'prompt' | 'ios' | 'iosOther' | 'inApp' | 'android' | 'macSafari' | 'firefox' | 'desktop';

let deferred: InstallPrompt | null = (window as { __ashenInstall?: InstallPrompt }).__ashenInstall ?? null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
let justInstalled = false;

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPrompt;
  changed();
});
addEventListener('appinstalled', () => {
  deferred = null;
  justInstalled = true;
  changed();
});

/** Running as the installed app (or just installed from this page). @public */
export function isInstalled(): boolean {
  return (
    justInstalled ||
    (navigator as { standalone?: boolean }).standalone === true ||
    matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches
  );
}

/** How to install here, or null once it's installed. */
export function installWay(): InstallWay | null {
  if (isInstalled()) return null;
  if (deferred) return 'prompt';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // In-app browsers: Facebook, Instagram, TikTok, Snapchat, LINE, WeChat, X, the Google app, Android web views.
  if (/FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\/|MicroMessenger|Twitter|GSA\//.test(ua) || /; wv\)/.test(ua)) return 'inApp';
  if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'iosOther' : 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'macSafari';
  return 'desktop';
}

/** Opens the browser's own install dialog; whether the player said yes (null: no dialog to open). */
export async function promptInstall(): Promise<boolean | null> {
  const e = deferred;
  if (!e) return null;
  // (One use per event: the browser sends a new one if the player may still install.)
  deferred = null;
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    changed();
    return outcome === 'accepted';
  } catch {
    changed();
    return null;
  }
}

/** Called when installing becomes possible, is used up, or is done; returns the unsubscribe. */
function onInstallChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** True while the title should offer an Install button. */
export function useInstall(): boolean {
  return useSyncExternalStore(onInstallChange, () => installWay() !== null, () => false);
}
