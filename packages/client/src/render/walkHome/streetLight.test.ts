import { describe, expect, it } from 'vitest';
import { BAY } from '@lodgy/shared';
import { LAMP_Y, LAMP_Z, WALL_Z, lampX, streetLight } from './streetLight';

const sum = (c: readonly number[]) => c[0]! + c[1]! + c[2]!;

describe('the dawn light', () => {
  it('stands a lamp at every second joint', () => {
    expect(lampX(0)).toBeCloseTo(BAY * 0.5);
    expect(lampX(BAY * 2.5)).toBeCloseTo(BAY * 2.5);
    expect(lampX(BAY * 3)).toBeCloseTo(BAY * 2.5);
  });

  it('is cool from the sky and warm by a lamp', () => {
    const [r, , b] = streetLight(lampX(0) + BAY, 3, 0, 0, 1, 0);
    expect(b).toBeGreaterThan(r);
    const near = streetLight(lampX(0), LAMP_Y - 0.5, WALL_Z, 0, 0, 1);
    const far = streetLight(lampX(0) + BAY, LAMP_Y - 0.5, WALL_Z, 0, 0, 1);
    expect(near[0] / near[2]).toBeGreaterThan(far[0] / far[2]);
    expect(Math.abs(LAMP_Z - WALL_Z)).toBeGreaterThan(1);
  });

  it('is darker at the foot of a wall', () => {
    const x = lampX(0) + BAY;
    expect(sum(streetLight(x, 0.05, WALL_Z, 0, 0, 1))).toBeLessThan(sum(streetLight(x, 2.5, WALL_Z, 0, 0, 1)) * 0.85);
  });

  it('gives what faces the way he walks a little peach', () => {
    const x = lampX(0) + BAY;
    const right = streetLight(x, 3, 0, 1, 0, 0);
    const left = streetLight(x, 3, 0, -1, 0, 0);
    expect(right[0] - left[0]).toBeGreaterThan(right[2] - left[2]);
  });

  it('adds the lit windows it is given', () => {
    const x = lampX(0) + BAY;
    const with_ = streetLight(x, 2, WALL_Z, 0, 0, 1, [{ x, y: 2, z: WALL_Z + 0.5, reach: 2, strength: 0.5 }]);
    expect(sum(with_)).toBeGreaterThan(sum(streetLight(x, 2, WALL_Z, 0, 0, 1)));
  });
});
