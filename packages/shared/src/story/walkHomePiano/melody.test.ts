import { describe, expect, test } from 'vitest';
import { MELODY, createGuide, gamePiano } from './melody';

const BEAT = 60 / 58;
const LOOP = 36 * BEAT;
// Root of each bar's chord and its tones, in semitones above C.
const BARS: [number, number[]][] = [[9, [9, 0, 4]], [5, [5, 9, 0]], [0, [0, 4, 7]], [7, [7, 11, 2]], [9, [9, 0, 4]], [2, [2, 5, 9]], [5, [5, 9, 0]], [9, [9, 0, 4]]];
const barStart = (i: number) => (i * 4 + (i >= 4 ? 2 : 0)) * BEAT;

describe('the melody', () => {
  test('18: 24 to 40 notes from 60 to 77', () => {
    expect(MELODY.length).toBeGreaterThanOrEqual(24);
    expect(MELODY.length).toBeLessThanOrEqual(40);
    for (const m of MELODY) {
      expect(m.note).toBeGreaterThanOrEqual(60);
      expect(m.note).toBeLessThanOrEqual(77);
      expect(m.beats).toBeGreaterThan(0);
    }
    expect(MELODY.reduce((s, m) => s + m.beats, 0)).toBe(32);
  });

  test('19: the guide waits for the right pitch in any octave, loops and toggles', () => {
    const g = createGuide();
    expect(g.next).toBe(MELODY[0]!.note);
    g.hear(MELODY[0]!.note + 1);
    expect(g.next).toBe(MELODY[0]!.note);
    g.hear(MELODY[0]!.note - 12);
    expect(g.next).toBe(MELODY[1]!.note);
    for (const m of MELODY.slice(1)) g.hear(m.note);
    expect(g.next).toBe(MELODY[0]!.note);
    g.toggle();
    expect(g.next).toBeNull();
    g.hear(MELODY[0]!.note);
    g.toggle();
    expect(g.next).toBe(MELODY[0]!.note);
  });

  test("20: the game's piano is soft, slow, loops and gives the same span the same notes", () => {
    const all = gamePiano(0, LOOP);
    expect(all.length).toBeGreaterThan(MELODY.length + 24);
    for (const p of all) {
      expect(p.strength).toBeGreaterThanOrEqual(28);
      expect(p.strength).toBeLessThanOrEqual(60);
      expect(p.note).toBeGreaterThanOrEqual(45);
      expect(p.note).toBeLessThanOrEqual(77);
      expect(p.seconds).toBeGreaterThan(0);
    }
    expect(all.map((p) => p.at)).toEqual(all.map((p) => p.at).sort((a, b) => a - b));
    expect(gamePiano(0, LOOP)).toEqual(all);
    const pieces = [];
    for (let t = 0; t < LOOP; t += 0.25) pieces.push(...gamePiano(t, Math.min(LOOP, t + 0.25)));
    expect(pieces).toEqual(all);
    const later = gamePiano(3 * LOOP, 4 * LOOP);
    expect(later.map((p) => p.note)).toEqual(all.map((p) => p.note));
    expect(gamePiano(5, 5)).toEqual([]);
    expect(gamePiano(5, 4)).toEqual([]);
    expect(gamePiano(0, Infinity)).toEqual([]);
  });

  test('20: each bar starts in harmony and nothing struck together is a semitone apart', () => {
    const all = gamePiano(0, LOOP);
    BARS.forEach(([root, tones], i) => {
      const first = all.filter((p) => p.note >= 60 && p.at >= barStart(i) && p.at < barStart(i) + 0.1).map((p) => p.note % 12);
      expect(first.length).toBeGreaterThan(0);
      for (const pc of first) expect([...tones, ...[2, 9, 10, 11].map((d) => (root + d) % 12)]).toContain(pc);
    });
    for (const a of all) {
      for (const b of all) {
        if (a === b || Math.abs(a.at - b.at) > 0.1) continue;
        expect([1, 11]).not.toContain(Math.abs(a.note - b.note) % 12);
      }
    }
  });

  test('20: there is a rest between phrases', () => {
    const at = gamePiano(0, 2 * LOOP).map((p) => p.at);
    expect(Math.max(...at.slice(1).map((t, i) => t - at[i]!))).toBeGreaterThan(2 * BEAT);
  });
});
