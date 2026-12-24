import { describe, expect, it } from 'vitest';
import { beatOffset, createBeatJudge, createBeatRing, createBeatTicker, ringShape } from './beatRing';

const T = { period: 1.3, window: 0.2 };

describe('beatOffset', () => {
  it('is the signed time from the nearest beat, negative when early', () => {
    expect(beatOffset(1.3, T.period)).toBeCloseTo(0, 9);
    expect(beatOffset(1.2, T.period)).toBeCloseTo(-0.1, 9);
    expect(beatOffset(2.75, T.period)).toBeCloseTo(0.15, 9);
  });
});

describe('createBeatJudge', () => {
  it('hits within the window either side of a beat and misses outside it', () => {
    const judge = createBeatJudge(T);
    expect(judge.press(1.3 - 0.19)).toBe(true);
    expect(judge.press(2.6 + 0.19)).toBe(true);
    expect(judge.press(3.9 - 0.25)).toBe(false);
    expect(judge.press(5.2 + 0.25)).toBe(false);
  });

  it('counts one press a beat', () => {
    const judge = createBeatJudge(T);
    expect(judge.press(1.2)).toBe(true);
    expect(judge.press(1.4)).toBe(false);
    expect(judge.press(2.6)).toBe(true);
  });

  it('has no beat at the moment the clock starts', () => {
    expect(createBeatJudge(T).press(0.05)).toBe(false);
  });
});

describe('ringShape', () => {
  it('closes onto the target on each beat', () => {
    expect(ringShape(1.3, T).scale).toBeCloseTo(1, 6);
    expect(ringShape(2.6, T).scale).toBeCloseTo(1, 6);
    const early = ringShape(0.2, T).scale;
    const late = ringShape(1.0, T).scale;
    expect(early).toBeGreaterThan(late);
    expect(late).toBeGreaterThan(1);
  });

  it('is open exactly while a press would hit', () => {
    expect(ringShape(1.15, T).open).toBe(true);
    expect(ringShape(1.45, T).open).toBe(true);
    expect(ringShape(0.9, T).open).toBe(false);
    expect(ringShape(0, T).open).toBe(false);
  });
});

describe('createBeatTicker', () => {
  it('says once that a beat has passed, however late the frame', () => {
    const tick = createBeatTicker(1.3);
    expect(tick(0)).toBe(false);
    expect(tick(1.29)).toBe(false);
    expect(tick(1.31)).toBe(true);
    expect(tick(1.33)).toBe(false);
    expect(tick(6)).toBe(true);
    expect(tick(6.01)).toBe(false);
  });
});

describe('a ring anchored to the game’s own beats', () => {
  it('judges and ticks from the given first beat, and keeps its clock while the anchor holds', () => {
    let now = 50;
    let hits = 0;
    let ticks = 0;
    const node = () => ({ classList: { toggle: () => {}, add: () => {}, remove: () => {} }, style: {} as Record<string, string>, hidden: false, setAttribute: () => {}, addEventListener: () => {}, append: () => {}, remove: () => {} });
    const doc = { createElement: node, head: node(), body: node() } as unknown as Document;
    const ring = createBeatRing(doc, { timing: { period: 1, window: 0.2 }, now: () => now, label: 'F', touch: false, onHit: () => (hits += 1), onBeat: () => (ticks += 1) });
    ring.setVisible(true);
    ring.anchor(52);
    now = 52.1;
    ring.frame();
    expect(ticks).toBe(1);
    expect(ring.press()).toBe(true);
    ring.anchor(52);
    expect(ring.press()).toBe(false);
    now = 53.5;
    expect(ring.press()).toBe(false);
    now = 54;
    ring.frame();
    expect(ticks).toBe(2);
    expect(ring.press()).toBe(true);
    expect(hits).toBe(2);
  });
});
