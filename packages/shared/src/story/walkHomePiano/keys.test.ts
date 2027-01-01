import { describe, expect, test } from 'vitest';
import { BLACK_CODES, OCTAVE_BASES, WHITE_CODES, createHands } from './keys';

describe('the hands', () => {
  test('12: the two rows give their semitones, Z and X change the octave', () => {
    const h = createHands();
    const offsets = (codes: readonly string[]) => codes.map((c) => h.press(c, 0)[0]!.note - 60);
    expect(offsets(WHITE_CODES)).toEqual([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17]);
    expect(offsets(BLACK_CODES)).toEqual([1, 3, 6, 8, 10, 13, 15]);
    expect(OCTAVE_BASES).toEqual([48, 60, 72]);
    h.all(0);
    h.press('KeyZ', 0);
    h.press('KeyZ', 0);
    expect(h.base).toBe(48);
    h.octave(1, 0);
    h.press('KeyX', 0);
    h.press('KeyX', 0);
    expect(h.base).toBe(72);
    expect(h.press('KeyQ', 0)).toEqual([]);
    h.press('Space', 0);
    expect(h.pedalDown).toBe(true);
    h.release('Space', 0);
    expect(h.pedalDown).toBe(false);
  });

  test('13: a held key sounds once, its release ends what it started', () => {
    const h = createHands();
    expect(h.press('KeyA', 1)).toEqual([{ note: 60, strength: 84, at: 1 }]);
    expect(h.press('KeyA', 2)).toEqual([]);
    h.octave(1, 2);
    expect(h.release('KeyA', 3)).toEqual([{ note: 60, strength: 0, at: 3 }]);
    expect(h.release('KeyA', 3)).toEqual([]);
    h.octave(-1, 3);
    h.press('KeyK', 4);
    h.octave(1, 4);
    expect(h.press('KeyA', 4)[0]!.note).toBe(72);
    expect(h.release('KeyK', 5)).toEqual([]);
    expect(h.release('KeyA', 6)).toEqual([{ note: 72, strength: 0, at: 6 }]);
  });

  test('14: the pedal keeps releases, a new strike frees the note first, all releases all', () => {
    const h = createHands();
    h.pedal(true, 0);
    h.press('KeyA', 0);
    expect(h.release('KeyA', 1)).toEqual([]);
    expect(h.held()).toEqual([]);
    expect(h.sounding()).toEqual([60]);
    expect(h.press('KeyA', 2)).toEqual([{ note: 60, strength: 0, at: 2 }, { note: 60, strength: 84, at: 2 }]);
    h.release('KeyA', 2);
    h.press('KeyS', 3);
    expect(h.pedal(false, 4)).toEqual([{ note: 60, strength: 0, at: 4 }]);
    h.pedal(true, 4);
    h.press('KeyD', 4);
    h.release('KeyD', 4);
    expect(h.all(5)).toEqual([{ note: 62, strength: 0, at: 5 }, { note: 64, strength: 0, at: 5 }]);
    expect(h.sounding()).toEqual([]);
    expect(h.pedalDown).toBe(false);
  });

  test('15: strength 84 unless said, and fingers slide', () => {
    const h = createHands();
    expect(h.touch(60, true, 1, 0)).toEqual([{ note: 60, strength: 84, at: 0 }]);
    expect(h.touch(60, true, 1, 0)).toEqual([]);
    expect(h.touch(62, true, 1, 1, 40)).toEqual([{ note: 60, strength: 0, at: 1 }, { note: 62, strength: 40, at: 1 }]);
    h.touch(62, true, 2, 1);
    expect(h.touch(62, false, 1, 2)).toEqual([]);
    expect(h.touch(62, false, 2, 3)).toEqual([{ note: 62, strength: 0, at: 3 }]);
  });
});
