import { describe, expect, it } from 'vitest';
import { commandFor, COMMAND_IDS, COMMANDS, keyLabel, titleOf } from '../../editor/ui/shortcuts';

const press = (key: string, code: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
  commandFor({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });

describe('editor/ui/shortcuts', () => {
  it('gives no key to two commands', () => {
    const keys = COMMAND_IDS.flatMap((id) => COMMANDS[id].keys ?? []);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('answers every key it shows', () => {
    for (const id of COMMAND_IDS)
      for (const k of COMMANDS[id].keys ?? []) {
        const parts = k === '+' ? ['+'] : k.split('+');
        const key = parts.at(-1)!;
        const event = { key: parts.includes('shift') && key.length === 1 ? key.toUpperCase() : key, code: /^\d$/.test(key) ? `Digit${key}` : '' };
        expect(press(event.key, event.code, { ctrlKey: parts.includes('mod'), shiftKey: parts.includes('shift') }), k).toBe(id);
      }
  });

  it('reads the letter on the key, whatever the layout, and digits by their place', () => {
    // a French keyboard: Z is where an English one has W, and the digits need Shift
    expect(press('z', 'KeyW', { metaKey: true })).toBe('undo');
    expect(press('Z', 'KeyW', { metaKey: true, shiftKey: true })).toBe('redo');
    expect(press('&', 'Digit1')).toBe('start1');
    expect(press('à', 'Digit0')).toBe('fit');
    expect(press('?', 'Comma', { shiftKey: true })).toBe('help');
    // a Russian one
    expect(press('м', 'KeyV')).toBe('tool.select');
    // Shift alone changes nothing where no command has it
    expect(press('M', 'KeyM', { shiftKey: true })).toBe('minimap');
    expect(press('X', 'KeyX', { shiftKey: true })).toBe('tool.exit');
    // a French keyboard's digits, with Shift or without
    expect(press('2', 'Digit2', { shiftKey: true })).toBe('campaign');
    expect(press('é', 'Digit2')).toBe('start2');
    expect(press('p', 'KeyP', { metaKey: true })).toBeNull();
    expect(press('v', 'KeyV', { altKey: true })).toBeNull();
  });

  it('writes keys for the reader', () => {
    expect(keyLabel('mod+shift+z', false)).toBe('Ctrl+Shift+Z');
    expect(keyLabel('mod+shift+z', true)).toBe('⌘⇧Z');
    expect(keyLabel('+')).toBe('+');
    expect(titleOf('tool.start')).toBe('Hero Start (1–4)');
  });
});
