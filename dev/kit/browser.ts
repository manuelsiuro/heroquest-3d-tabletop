// What the audition pages ask of the browser: the clipboard, and the choices a page keeps in it.

/** Copies a text and says so on the button; with no clipboard access, selects it in `shown` to copy by hand. */
export async function copyText(text: string, btn: HTMLElement, shown: HTMLElement, idleLabel = 'Copy') {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren(shown);
    btn.textContent = 'Selected: press Ctrl/Cmd+C';
  }
  setTimeout(() => (btn.textContent = idleLabel), 2000);
}

/** A record kept in this browser under a key; empty if there is none, or it cannot be read. */
export function kept<T>(key: string): Record<string, T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}
