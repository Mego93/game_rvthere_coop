import { NEUTRAL_INPUT, type PianoNote } from '@lodgy/shared';
import { describe, expect, test, vi } from 'vitest';
import { createEars, createPost, seatedFields } from './streetPiano';

const strike = (at: number, note = 60): PianoNote => ({ note, strength: 80, at });
const lift = (at: number, note = 60): PianoNote => ({ note, strength: 0, at });

describe("Huu's notes on their way out", () => {
  test('go together, one message a tick, in order, and none without notes', () => {
    const send = vi.fn();
    const post = createPost(send);
    post.flush();
    expect(send).not.toHaveBeenCalled();
    post.add([strike(1)]);
    post.add([lift(1.1), strike(1.1, 62)]);
    post.flush();
    post.flush();
    expect(send.mock.calls).toEqual([[[strike(1), lift(1.1), strike(1.1, 62)]]]);
  });

  test('more than a message holds goes in two', () => {
    const send = vi.fn();
    const post = createPost(send);
    post.add(Array.from({ length: 50 }, (_, i) => lift(i)));
    post.flush();
    expect(send.mock.calls.map(([notes]) => notes.length)).toEqual([42, 8]);
  });
});

describe('a friend who hears them', () => {
  test('hears them in their rhythm, on the clock of his sound', () => {
    const heard = vi.fn();
    const ears = createEars(heard);
    ears.receive([strike(5), lift(5.4)], 100);
    ears.play(100, 7);
    expect(heard).not.toHaveBeenCalled();
    ears.play(100.28, 7.28);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls[0]![0]).toBe(60);
    expect(heard.mock.calls[0]![2]).toBeCloseTo(7.3, 5);
    ears.play(100.7, 7.7);
    expect(heard.mock.calls[1]!.slice(0, 2)).toEqual([60, 0]);
  });

  test('is not struck by all he missed while the page was hidden, but what sounds is let go', () => {
    const heard = vi.fn();
    const ears = createEars(heard);
    ears.receive([strike(5), strike(5.2, 64), lift(5.4), lift(5.4, 64)], 100);
    ears.play(110, 17);
    expect(heard.mock.calls.map(([, strength]) => strength)).toEqual([0, 0]);
  });
});

describe('the controls at the piano', () => {
  const held = { ...NEUTRAL_INPUT, moveX: 1, use: true };
  test('walking is left as it is', () => {
    expect(seatedFields(held, { seated: false }, false, true)).toEqual(held);
  });
  test('on a phone only the button gets him up: a thumb beside the keys does not', () => {
    expect(seatedFields(held, { seated: true }, false, true)).toMatchObject({ moveX: 0, use: false });
    expect(seatedFields(held, { seated: true }, true, true).moveX).toBe(1);
  });
  test('on a computer an arrow does too', () => {
    expect(seatedFields(held, { seated: true }, false, false).moveX).toBe(1);
    expect(seatedFields({ ...held, moveX: 0 }, { seated: true }, true, false).moveX).toBe(1);
  });
});
