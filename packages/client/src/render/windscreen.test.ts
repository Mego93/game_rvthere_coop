import { describe, expect, test } from 'vitest';
import { SHEET_SECONDS, clearPatch, createWindscreen, fogAt, sheetAt, wiperAngle } from './windscreen';

// A canvas that only counts what is asked of it.
function fakeDocument() {
  const calls: string[] = [];
  const context = () => new Proxy({} as Record<string, unknown>, {
    get: (store, key: string) => store[key] ?? (key.startsWith('create') ? () => ({ addColorStop: () => {} }) : (...args: unknown[]) => void calls.push(`${key} ${args.length}`)),
    set: (store, key: string, value) => ((store[key] = value), true),
  });
  const canvas = () => ({ width: 0, height: 0, style: {} as Record<string, string>, getContext: context, remove: () => calls.push('remove'), setAttribute: () => {} });
  return { calls, doc: { createElement: canvas } as unknown as Document };
}

describe('the glass', () => {
  test('clear with no steam; at full steam it hides nearly all from the driver and less from a passenger', () => {
    expect(fogAt(0, 'driver')).toBe(0);
    expect(fogAt(100, 'driver')).toBeGreaterThan(0.9);
    expect(fogAt(100, 'passenger')).toBeLessThan(fogAt(100, 'driver') - 0.3);
    expect(fogAt(40, 'driver')).toBeLessThan(fogAt(80, 'driver'));
  });

  test('however steamed, a clear patch the size of a hand stays before the driver', () => {
    const { x, y, radius } = clearPatch(1280, 720);
    expect(radius).toBeGreaterThan(720 * 0.08);
    expect(radius).toBeLessThan(720 * 0.2);
    expect(x).toBeLessThan(640);
    expect(y).toBeGreaterThan(300);
  });

  test('a sheet of water comes at once and runs off', () => {
    expect(sheetAt(-1)).toBe(0);
    expect(sheetAt(0.05)).toBeGreaterThan(0.8);
    expect(sheetAt(SHEET_SECONDS / 2)).toBeLessThan(sheetAt(0.2));
    expect(sheetAt(SHEET_SECONDS + 0.01)).toBe(0);
  });

  test('the arm sweeps to and fro across the glass', () => {
    const angles = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2].map(wiperAngle);
    expect(Math.min(...angles)).toBeGreaterThanOrEqual(-Math.PI * 0.45);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(1.5);
  });

  test('nothing is drawn or shown while there is neither steam nor water', () => {
    const { doc, calls } = fakeDocument();
    const screen = createWindscreen(doc, { lite: true });
    screen.update({ steam: 0, wiping: false, role: 'driver', now: 1 });
    expect(screen.element.style.display).toBe('none');
    screen.update({ steam: 50, wiping: false, role: 'driver', now: 1.1 });
    expect(screen.element.style.display).toBe('block');
    expect(calls.length).toBeGreaterThan(0);
    screen.splash(2);
    screen.update({ steam: 0, wiping: false, role: 'driver', now: 2.1 });
    expect(screen.element.style.display).toBe('block');
    screen.update({ steam: 0, wiping: false, role: 'driver', now: 9 });
    expect(screen.element.style.display).toBe('none');
    screen.dispose();
    expect(calls).toContain('remove');
  });
});
