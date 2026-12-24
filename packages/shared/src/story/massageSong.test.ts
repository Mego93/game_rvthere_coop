import { describe, expect, test } from 'vitest';
import { hashSeed } from '../ambient';
import { massageSong, type SongMove } from './massageSong';

const between = (song: SongMove[], from: number, to: number) => song.filter((move) => move.beat >= from && move.beat < to);
const sections = [[0, 64], [64, 160], [160, 280], [280, 304], [304, 360], [360, 384]] as const;

describe.each([false, true])('the song, late %s', (late) => {
  const song = massageSong(late);
  const beats = [...new Set(song.map((move) => move.beat))];
  const on = (beat: number) => song.filter((move) => move.beat === beat).map((move) => move.lane);

  test('has its moves by section', () => {
    expect(sections.map(([from, to]) => between(song, from, to).length)).toEqual([late ? 35 : 20, 45, 85, 0, 45, 5]);
    expect(song.length).toBe(late ? 215 : 200);
    expect(between(song, 0, 32).length).toBe(late ? 25 : 10);
  });

  test('is in order, on whole beats, with time to press the first and the last', () => {
    expect(song.every((move, i) => Number.isInteger(move.beat) && (i === 0 || move.beat >= song[i - 1]!.beat))).toBe(true);
    expect(song[0]!.beat).toBeGreaterThanOrEqual(2);
    expect(song.at(-1)!.beat).toBeLessThanOrEqual(382);
  });

  test('never has more than two on a beat, one lane twice, or pairs outside the drums and the last knots', () => {
    for (const beat of beats) {
      const lanes = on(beat);
      expect(lanes.length).toBeLessThanOrEqual(2);
      expect(new Set(lanes).size).toBe(lanes.length);
      if (lanes.length === 2) expect((beat >= 160 && beat < 280) || (beat >= 304 && beat < 360)).toBe(true);
    }
    expect(beats.some((beat) => on(beat).length === 2)).toBe(true);
  });

  test('has no lane more than three times in a row', () => {
    for (let i = 3; i < beats.length; i += 1) for (const lane of [0, 1, 2, 3] as const) expect([i - 3, i - 2, i - 1, i].every((at) => on(beats[at]!).includes(lane))).toBe(false);
  });
});

test('is fixed', () => {
  expect([false, true].map((late) => hashSeed(JSON.stringify(massageSong(late))))).toEqual([4286435645, 3231833779]);
  expect(massageSong(false)).toEqual(massageSong(false));
});
