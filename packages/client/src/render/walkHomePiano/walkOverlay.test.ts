import { describe, expect, it } from 'vitest';
import { LAST_WORDS, curtainAt } from './walkOverlay';
import { endingAt } from '@lodgy/shared';

const at = (seconds: number) => curtainAt(endingAt(seconds));

describe('what covers the street once he is home', () => {
  it('covers nothing while he walks', () => {
    expect(curtainAt({ stage: 'street', into: 0, length: 0 })).toEqual({ phone: 0, photo: 0, dark: 0, words: 0 });
  });
  it('shows the phone, then the picture whole, then neither', () => {
    expect(at(1)).toMatchObject({ phone: 1, photo: 0 });
    expect(at(6)).toMatchObject({ phone: 0, photo: 1 });
    expect(at(11.5)).toEqual({ phone: 0, photo: 0, dark: 0, words: 0 });
  });
  it('is wholly dark before the words, and stays dark after them', () => {
    expect(at(17.95).dark).toBe(1);
    expect(at(20.5)).toMatchObject({ dark: 1, words: 1 });
    expect(at(60)).toMatchObject({ dark: 1, words: 0 });
  });
  it('never leaves 0 to 1, and never jumps', () => {
    let last = at(0);
    for (let t = 0; t < 26; t += 1 / 60) {
      const now = at(t);
      for (const key of ['phone', 'photo', 'dark', 'words'] as const) {
        expect(now[key]).toBeGreaterThanOrEqual(0);
        expect(now[key]).toBeLessThanOrEqual(1);
        expect(Math.abs(now[key] - last[key])).toBeLessThan(0.08);
      }
      last = now;
    }
  });
  it('ends on the owner\'s words', () => expect(LAST_WORDS).toBe('Le mal est fait.'));
});
