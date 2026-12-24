import { describe, expect, it } from 'vitest';
import { vec3 } from '../math';
import { atDoor, newLost, stepLost } from './drive';

const run = (lost: ReturnType<typeof newLost>, distance: number, seconds: number, present = 6) => {
  for (let i = 0; i < seconds; i++) stepLost(lost, distance, 1, present);
  return lost.help;
};

describe('the drive', () => {
  it('helps a lone friend from the start', () => {
    expect(run(newLost(), 1000, 1, 1)).toBe(true);
  });

  it('helps after 120 s without the best road distance falling by 50 m, and keeps helping', () => {
    const lost = newLost();
    expect(run(lost, 1000, 100)).toBe(false);
    expect(run(lost, 950, 119)).toBe(false);
    // Going back and coming again to the same best is no progress.
    expect(run(lost, 1100, 1)).toBe(false);
    expect(run(lost, 901, 1)).toBe(true);
    expect(run(lost, 10, 1)).toBe(true);
  });

  it('counts small gains toward the 50 m', () => {
    const lost = newLost();
    for (let d = 1000; d > 0; d -= 10) expect(run(lost, d, 20)).toBe(false);
  });

  it('counts at the door who is within 15 m, on foot and not down', () => {
    const at = (id: 'luiz' | 'huu' | 'nandan' | 'rafael', x: number, extra: object = {}) => ({ id, pos: vec3(x, 0, 0), seat: null, downed: null, ...extra });
    expect(atDoor(vec3(0, 0, 0), [at('luiz', 15), at('huu', 15.1), at('nandan', 1, { seat: 'driver' }), at('rafael', 1, { downed: 0 })])).toEqual(['luiz']);
  });
});
