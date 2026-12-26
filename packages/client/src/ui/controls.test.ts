import { expect, test } from 'vitest';
import { KEY_BINDINGS } from '../input/keyboard';
import { FINAL_RESTART_PENALTY } from '@lodgy/shared';
import { CONTROLS, EXTRA_CODES, TOUCH_CONTROLS, createControlsPanel, isHelpKey, isViewKey, keyLabel, keyLabels, missingFromControls } from './controls';

const plain = { code: 'KeyH', repeat: false, ctrlKey: false, metaKey: false, altKey: false };

test('T11: every key the keyboard reads appears in CONTROLS, and so do F3, Escape, M and H', () => {
  const listed = new Set(CONTROLS.flatMap((entry) => entry.keys));
  for (const binding of KEY_BINDINGS) expect(listed.has(binding.code), binding.code).toBe(true);
  for (const code of EXTRA_CODES) expect(listed.has(code), code).toBe(true);
  expect(missingFromControls()).toEqual([]);
});

test('T11: reset is X and help is H, and R stays reel out', () => {
  const action = (code: string) => CONTROLS.find((entry) => entry.keys.includes(code))?.action ?? '';
  expect(action('KeyX')).toMatch(/reset/i);
  expect(action('KeyH')).toMatch(/help/i);
  expect(action('KeyR')).toMatch(/reel out/i);
});

test('E1: B opens the emote wheel and is listed with the other extra codes', () => {
  expect(EXTRA_CODES).toContain('KeyB');
  expect(CONTROLS.find((entry) => entry.keys.includes('KeyB'))?.action).toBe('Emote wheel');
});

test('H opens the panel except while typing or with a modifier held', () => {
  expect(isHelpKey(plain, 'CANVAS')).toBe(true);
  expect(isHelpKey(plain, 'input')).toBe(false);
  expect(isHelpKey(plain, 'TEXTAREA')).toBe(false);
  expect(isHelpKey({ ...plain, ctrlKey: true }, null)).toBe(false);
  expect(isHelpKey({ ...plain, repeat: true }, null)).toBe(false);
  expect(isHelpKey({ ...plain, code: 'KeyJ' }, null)).toBe(false);
});

class FakeEl {
  id = '';
  hidden = false;
  href = '';
  target = '';
  rel = '';
  type = '';
  textContent = '';
  style: Record<string, string> = {};
  children: FakeEl[] = [];
  listeners = new Map<string, ((event: unknown) => void)[]>();
  constructor(readonly tag: string) {}
  append(...nodes: (FakeEl | string)[]) {
    for (const node of nodes) if (typeof node !== 'string') this.children.push(node);
  }
  setAttribute() {}
  focus() {}
  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  fire(type: string, event: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
  find(id: string): FakeEl | undefined {
    return this.id === id ? this : this.children.map((child) => child.find(id)).find(Boolean);
  }
}

test('the Credits link opens the credits panel through the callback, closes the help and does not follow the href', () => {
  const body = new FakeEl('body');
  const doc = { createElement: (tag: string) => new FakeEl(tag), body, defaultView: null } as unknown as Document;
  const changes: boolean[] = [];
  let credits = 0;
  const panel = createControlsPanel(doc, (open) => changes.push(open), () => credits++);
  panel.open();
  let prevented = false;
  body.find('controls-credits')!.fire('click', { preventDefault: () => (prevented = true) });
  expect(prevented).toBe(true);
  expect(credits).toBe(1);
  expect(panel.isOpen()).toBe(false);
  expect(changes).toEqual([true, false]);
});

test('the reset line states the final restart penalty', () => {
  expect(CONTROLS.find((entry) => entry.keys.includes('KeyX'))!.action).toContain(`${FINAL_RESTART_PENALTY} s`);
});

test('B13: Shift, C and slide are listed, and both Shift codes show as one cap', () => {
  const rows = (code: string) => CONTROLS.filter((entry) => entry.keys.includes(code)).map((entry) => entry.action);
  expect(rows('ShiftLeft').join('|')).toMatch(/sprint/i);
  expect(rows('ShiftRight').join('|')).toMatch(/sprint/i);
  expect(rows('KeyC').join('|')).toMatch(/crouch/i);
  expect(rows('KeyC').join('|')).toMatch(/slide/i);
  expect(keyLabel('ShiftLeft')).toBe('Shift');
  expect(keyLabel('ShiftRight')).toBe('Shift');
  expect(keyLabels(['ShiftLeft', 'ShiftRight'])).toEqual(['Shift']);
  expect(keyLabels(['ShiftLeft', 'KeyC'])).toEqual(['Shift', 'C']);
});

test('V toggles the camera view, is listed as an extra code, and ignores fields and modifiers', () => {
  expect(EXTRA_CODES).toContain('KeyV');
  expect(CONTROLS.find((entry) => entry.keys.includes('KeyV'))?.action).toMatch(/first|third|view/i);
  const v = { ...plain, code: 'KeyV' };
  expect(isViewKey(v, 'CANVAS')).toBe(true);
  expect(isViewKey(v, null)).toBe(true);
  expect(isViewKey(v, 'input')).toBe(false);
  expect(isViewKey({ ...v, repeat: true }, null)).toBe(false);
  expect(isViewKey({ ...v, ctrlKey: true }, null)).toBe(false);
  expect(isViewKey(plain, null)).toBe(false);
});

test('a phone is told what to touch, and no key', () => {
  const words = TOUCH_CONTROLS.map((entry) => `${entry.group}: ${entry.control}: ${entry.action}`).join('\n');
  for (const needed of [/left half/, /right half/, /Jump/, /Sprint/, /Act/, /hand/, /Brake/, /Fire/, /Reel in/, /Reset/, /Menu/, /Chat/, /Emote/, /eye/, /faces/]) expect(words).toMatch(needed);
  expect(words).not.toMatch(/\b(Space|Shift|Escape|Tab|press [A-Z]\b)/);
  // Crouch and slide have no button.
  expect(words).not.toMatch(/crouch|slide/i);
});
