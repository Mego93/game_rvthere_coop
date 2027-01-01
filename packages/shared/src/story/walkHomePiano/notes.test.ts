import { describe, expect, test } from 'vitest';
import { createNoteGate, createPlayback, isPianoNote } from './notes';

const n = (note: number, strength: number, at: number) => ({ note, strength, at });

describe('the gate', () => {
  test('16: only whole notes in range', () => {
    expect(isPianoNote(n(48, 0, 0))).toBe(true);
    expect(isPianoNote(n(89, 127, -3.5))).toBe(true);
    for (const bad of [null, undefined, 3, 'x', [], {}, n(47, 1, 0), n(90, 1, 0), n(60.5, 1, 0), n(60, 128, 0), n(60, -1, 0), n(60, 1, Number.NaN), n(60, 1, Infinity), { note: '60', strength: 1, at: 0 }]) expect(isPianoNote(bad)).toBe(false);
  });

  test('16: no time running backward, no release without a strike', () => {
    const gate = createNoteGate();
    expect(gate.accept({}, 0)).toBe(false);
    expect(gate.accept(n(60, 0, 1), 0)).toBe(false);
    expect(gate.accept(n(60, 50, 2), 0)).toBe(true);
    expect(gate.accept(n(62, 50, 1), 0)).toBe(false);
    expect(gate.accept(n(62, 0, 3), 0)).toBe(false);
    expect(gate.accept(n(60, 0, 1), 0)).toBe(true);
    expect(gate.accept(n(60, 0, 4), 0)).toBe(false);
  });

  test('16: a sender whose page was loaded again is heard again, and no faster for it', () => {
    const gate = createNoteGate();
    expect(gate.accept(n(60, 50, 500), 10)).toBe(true);
    expect(gate.accept(n(60, 50, 3), 20)).toBe(true);
    expect(gate.accept(n(62, 50, 4), 21)).toBe(true);
    let passed = 0;
    for (let i = 0; i < 200; i++) if (gate.accept(n(60, 50, i % 2 ? 1000 : 10), 30)) passed += 1;
    expect(passed).toBeLessThanOrEqual(40);
  });

  test('16: 20 strikes a second of the sender, 40 of arrival, releases always pass', () => {
    const gate = createNoteGate();
    const passed = Array.from({ length: 30 }, (_, i) => gate.accept(n(48 + i, 80, i * 0.01), i));
    expect(passed.filter(Boolean)).toHaveLength(20);
    expect(gate.accept(n(48, 0, 0.3), 30)).toBe(true);
    expect(gate.accept(n(70, 80, 1.001), 31)).toBe(true);
    const steady = createNoteGate();
    for (let i = 0; i < 100; i++) expect(steady.accept(n(60, 80, i * 0.05), i * 0.05)).toBe(true);
    const flood = createNoteGate();
    const burst = Array.from({ length: 100 }, (_, i) => flood.accept(n(48 + (i % 42), 80, i), 5));
    expect(burst.filter(Boolean)).toHaveLength(40);
    expect(flood.accept(n(48, 0, 0), 5)).toBe(true);
    expect(flood.accept(n(60, 80, 200), 6.1)).toBe(true);
  });
});

describe('playing back', () => {
  test("17: 0.3 s late, then the sender's distances", () => {
    const p = createPlayback();
    p.receive(n(60, 80, 100), 10);
    p.receive(n(62, 80, 100.5), 10.4);
    expect(p.due(10.29)).toEqual([]);
    expect(p.due(10.29, 0.02)).toEqual([{ note: 60, strength: 80, when: expect.closeTo(10.3, 6) }]);
    expect(p.due(11)).toEqual([{ note: 62, strength: 80, when: expect.closeTo(10.8, 6) }]);
    expect(p.due(11)).toEqual([]);
  });

  test('17: a late one sounds at once and the rest move with it', () => {
    const p = createPlayback(0.3);
    p.receive(n(60, 80, 0), 0);
    p.receive(n(62, 80, 0.2), 1);
    p.receive(n(64, 80, 0.5), 1.1);
    expect(p.due(5).map((d) => d.when)).toEqual([0.3, 1, expect.closeTo(1.3, 6)]);
  });

  test('17: after 2 s of quiet the delay starts afresh, and no note waits for ever', () => {
    const p = createPlayback();
    p.receive(n(60, 80, 0), 0);
    p.receive(n(62, 80, 3), 2.5);
    expect(p.due(9).map((d) => d.when)).toEqual([0.3, 2.8]);
    p.receive(n(60, 80, 1e9), 3);
    expect(p.due(3.3)).toHaveLength(1);
  });
});
