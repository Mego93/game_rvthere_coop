import { describe, expect, test } from 'vitest';
import { loadSway, saveSway, swayLabel } from './sway';

const memory = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
};
const blocked = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: (): void => {
    throw new Error('blocked');
  },
};

describe('vehicle sway preference', () => {
  test('1: it is on until switched off, and the choice is remembered', () => {
    const store = memory();
    expect(loadSway(store)).toBe(true);
    saveSway(false, store);
    expect(store.getItem('lodgy.sway')).toBe('0');
    expect(loadSway(store)).toBe(false);
    saveSway(true, store);
    expect(loadSway(store)).toBe(true);
  });

  test('2: blocked or missing storage leaves it on and never throws', () => {
    expect(loadSway(blocked)).toBe(true);
    expect(loadSway(null)).toBe(true);
    expect(() => saveSway(false, blocked)).not.toThrow();
    expect(() => saveSway(false, null)).not.toThrow();
  });

  test('3: the menu label says the state', () => {
    expect(swayLabel(true)).toBe('Vehicle sway: on');
    expect(swayLabel(false)).toBe('Vehicle sway: off');
  });
});
