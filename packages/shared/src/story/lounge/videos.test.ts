import { describe, expect, test } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { mulberry32 } from '../../ambient';
import { loungeAsks, loungeNextVideo, loungePassers, loungeStarWalk, loungeWalkAt } from './videos';

const videosFor = (present: CharacterId[]) => {
  const out: [string, CharacterId][] = [];
  let last = -1;
  for (;;) {
    const next = loungeNextVideo(last, out.length, present);
    if (!next) return out;
    out.push([next.kind, next.star]);
    last = next.order;
  }
};

describe('who stars', () => {
  test('each group of one to six, taken in join order', () => {
    for (let n = 1; n <= 6; n++) {
      const present = [...CHARACTER_IDS].slice(0, n);
      const stars = (['alexander', 'rafael', 'nandan'] as const).filter((id) => present.includes(id));
      if (stars.length > 0) expect(videosFor(present).map(([, star]) => star)).toEqual(stars);
      else expect(videosFor(present)).toEqual([['guide', present[0]]]);
    }
  });
  test('the kinds follow the stars', () => {
    expect(videosFor(['nandan', 'rafael', 'alexander'])).toEqual([['sartorial', 'alexander'], ['buffet', 'rafael'], ['card', 'nandan']]);
  });
  test('none of the three: the first other friend; only Luiz: a review', () => {
    expect(videosFor(['luiz', 'huu', 'sounile'])).toEqual([['guide', 'huu']]);
    expect(videosFor(['luiz'])).toEqual([['review', 'luiz']]);
    expect(videosFor([])).toEqual([]);
  });
  test('never goes back in the order, and no guide after a star', () => {
    expect(loungeNextVideo(1, 1, ['alexander', 'rafael'])).toBeNull();
    expect(loungeNextVideo(0, 1, ['sounile'])).toBeNull();
    expect(loungeNextVideo(-1, 1, ['alexander'])).toBeNull();
  });
});

describe('seeded data keeps its limits', () => {
  test('200 seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rand = mulberry32(seed);
      const from = (seed % 9) - 4;
      const walk = loungeStarWalk(rand, from);
      expect(walk[0]).toEqual({ t: 0, x: from });
      expect(walk.at(-1)!.t).toBeGreaterThanOrEqual(25);
      let stops = 0;
      for (let i = 1; i < walk.length; i++) {
        const a = walk[i - 1]!;
        const b = walk[i]!;
        expect(b.t).toBeGreaterThan(a.t);
        expect(Math.abs(b.x)).toBeLessThanOrEqual(4);
        expect(Math.abs(b.x - a.x) / (b.t - a.t)).toBeLessThanOrEqual(1.5 + 1e-9);
        if (a.x === b.x && a.t < 25) stops += 1;
      }
      expect(stops).toBeGreaterThanOrEqual(5);
      expect(loungeWalkAt(walk, 0).x).toBe(from);

      const asks = loungeAsks(rand);
      expect(asks).toHaveLength(8);
      asks.forEach((choice, i) => {
        expect([0, 1, 2]).toContain(choice);
        if (i >= 2) expect(choice === asks[i - 1] && choice === asks[i - 2]).toBe(false);
      });

      const passers = loungePassers(rand);
      expect(passers).toHaveLength(5);
      passers.forEach((passer, i) => {
        expect(passer.at).toBeGreaterThanOrEqual(2);
        expect(passer.at).toBeLessThanOrEqual(19);
        expect([-1, 1]).toContain(passer.dir);
        if (i > 0) expect(passer.at).toBeGreaterThanOrEqual(passers[i - 1]!.at);
      });
    }
  });
});
